-- O30 (#413): a thread about an admin post between the member who responded and the staff side. The member sees
-- Kingdom Connect; any Administrator reads and replies. A staff thread keeps the member in member_a and leaves
-- member_b empty. A staff message has no sender_id; which staff account sent it is kept in
-- private.staff_message_senders, which members can never read, so no staff id reaches a member's device, Realtime
-- included. The staff side shares one read mark, staff_read_at.

alter table public.message_threads alter column member_b drop not null;
alter table public.message_threads add column staff_side boolean not null default false;
alter table public.message_threads add column staff_read_at timestamptz;
alter table public.message_threads drop constraint message_threads_check;
alter table public.message_threads add constraint message_threads_sides check (
  (not staff_side and member_b is not null and member_a < member_b)
  or (staff_side and member_b is null and opportunity_id is not null and idea_id is null)
);

alter table public.messages alter column sender_id drop not null;

create table private.staff_message_senders (
  message_id uuid primary key references public.messages (id) on delete cascade,
  staff_id uuid not null references public.staff (id),
  created_at timestamptz not null default now()
);
revoke all on private.staff_message_senders from public, anon, authenticated;

grant select (staff_side) on public.message_threads to authenticated;

-- An open response to an admin post: the thread is open to send while it is New or Shortlisted.
create function access.staff_thread_open(thread uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_threads t
                 join public.responses r on r.opportunity_id = t.opportunity_id and r.member_id = t.member_a
                 where t.id = thread and t.staff_side and t.status <> 'closed'
                   and r.status in ('new', 'shortlisted'));
$$;

-- Whether the caller wrote this message: their own member message, or a staff message they sent.
create function access.sent_by_me(message uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages m where m.id = message and m.sender_id = auth.uid())
      or exists (select 1 from private.staff_message_senders s
                 where s.message_id = message and s.staff_id = auth.uid() and (select access.is_staff()));
$$;

create or replace function access.can_read_thread(thread uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_threads t
                 where t.id = thread
                   and (((select access.is_member()) and auth.uid() in (t.member_a, t.member_b))
                        or ((select access.is_staff()) and (t.status = 'reported' or t.staff_side))));
$$;

create or replace function access.can_send(thread uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.message_threads t
                 where t.id = thread and t.status <> 'closed'
                   and case
                     when t.staff_side then
                       ((select access.is_staff()) or ((select access.is_member()) and auth.uid() = t.member_a))
                       and access.staff_thread_open(t.id)
                     else
                       (select access.is_member())
                       and auth.uid() in (t.member_a, t.member_b)
                       and (access.is_connected(t.member_a, t.member_b)
                            or (t.idea_id is not null and access.idea_partners(t.member_a, t.member_b, t.idea_id))
                            or (t.opportunity_id is not null
                                and access.response_partners(t.member_a, t.member_b, t.opportunity_id)))
                       and not access.is_blocked(t.member_a, t.member_b)
                   end);
$$;

create or replace function access.thread_file_writable(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and split_part(path, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then exists (select 1 from public.messages m
                 where m.id = split_part(path, '/', 2)::uuid
                   and m.thread_id = split_part(path, '/', 1)::uuid
                   and access.sent_by_me(m.id) and m.deleted_at is null
                   and access.can_send(m.thread_id))
    else false
  end;
$$;

drop policy "the sender attaches" on public.message_attachments;
create policy "the sender attaches" on public.message_attachments for insert to authenticated
  with check (exists (select 1 from public.messages m
                      where m.id = message_id and access.sent_by_me(m.id) and m.deleted_at is null
                        and access.can_send(m.thread_id)
                        and storage_path like m.thread_id::text || '/' || m.id::text || '/%'));

drop policy "the sender deletes" on public.messages;
create policy "the sender deletes" on public.messages for update to authenticated
  using (access.sent_by_me(id)) with check (access.sent_by_me(id));

drop policy "the two members, or staff once reported" on public.message_threads;
create policy "the two members, or staff once reported or on their side" on public.message_threads
  for select to authenticated
  using (((select access.is_member()) and (select auth.uid()) in (member_a, member_b))
         or ((select access.is_staff()) and (status = 'reported' or staff_side)));

-- A staff message is unread for the member like any other: its sender_id is empty, never the member's. The list
-- and one thread's details carry the post a thread is about, so threads with Kingdom Connect can be told apart.
drop function public.my_threads();
drop function access.my_threads();
create function access.my_threads()
returns table (thread_id uuid, other_id uuid, full_name text, photo_path text, last_body text,
               last_deleted boolean, last_message_at timestamptz, unread boolean, idea_id uuid, idea_title text,
               opportunity_id uuid, opportunity_title text)
language sql stable security definer set search_path = '' as $$
  select t.id, o.other, p.full_name, p.photo_path, last.body, last.deleted_at is not null,
         t.last_message_at,
         exists (select 1 from public.messages m
                 where m.thread_id = t.id and m.sender_id is distinct from auth.uid() and m.deleted_at is null
                   and m.created_at > coalesce((select r.last_read_at from public.thread_reads r
                                                where r.thread_id = t.id and r.member_id = auth.uid()),
                                               '-infinity')),
         t.idea_id, i.title, t.opportunity_id, op.title
  from public.message_threads t
  cross join lateral (select case when t.member_a = auth.uid() then t.member_b else t.member_a end as other) o
  left join public.profiles p on p.member_id = o.other
    and not access.is_blocked(o.other, auth.uid())
    and (not p.hidden_from_directory or access.is_connected(o.other, auth.uid())
         or access.idea_partners(o.other, auth.uid()))
  left join public.ideas i on i.id = t.idea_id
  left join public.opportunities op on op.id = t.opportunity_id
  cross join lateral (select m.body, m.deleted_at from public.messages m
                      where m.thread_id = t.id order by m.created_at desc limit 1) last
  where (select access.is_member()) and auth.uid() in (t.member_a, t.member_b)
  order by t.last_message_at desc;
$$;
create function public.my_threads()
returns table (thread_id uuid, other_id uuid, full_name text, photo_path text, last_body text,
               last_deleted boolean, last_message_at timestamptz, unread boolean, idea_id uuid, idea_title text,
               opportunity_id uuid, opportunity_title text)
language sql stable security invoker set search_path = '' as $$ select * from access.my_threads(); $$;

drop function public.thread_details(uuid);
drop function access.thread_details(uuid);
create function access.thread_details(thread uuid)
returns table (can_send boolean, idea_id uuid, idea_title text, opportunity_title text)
language sql stable security definer set search_path = '' as $$
  select access.can_send(t.id), t.idea_id, i.title, op.title
  from public.message_threads t
  left join public.ideas i on i.id = t.idea_id
  left join public.opportunities op on op.id = t.opportunity_id
  where t.id = thread and (select access.is_member()) and auth.uid() in (t.member_a, t.member_b);
$$;
create function public.thread_details(thread uuid)
returns table (can_send boolean, idea_id uuid, idea_title text, opportunity_title text)
language sql stable security invoker set search_path = '' as $$ select * from access.thread_details(thread); $$;

revoke all on function access.my_threads(), public.my_threads(), access.thread_details(uuid),
  public.thread_details(uuid) from public, anon;
grant execute on function access.my_threads(), public.my_threads(), access.thread_details(uuid),
  public.thread_details(uuid) to authenticated;

-- The responder's "Message" button finds the staff thread for an admin post too.
create or replace function access.opportunity_thread(opportunity uuid, other uuid default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select t.id from public.message_threads t
     cross join lateral (select coalesce(other, (select o.poster_member_id from public.opportunities o
                                                 where o.id = opportunity)) as who) w
     where t.opportunity_id = opportunity and t.idea_id is null and not t.staff_side
       and t.member_a = least(auth.uid(), w.who) and t.member_b = greatest(auth.uid(), w.who)
       and (select access.is_member())),
    (select t.id from public.message_threads t
     where t.opportunity_id = opportunity and t.staff_side and t.member_a = auth.uid() and other is null
       and (select access.is_member())));
$$;

-- C3 for a staff message names Kingdom Connect. A member's message to the staff side waits in the staff inbox.
create or replace function private.after_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  thread public.message_threads;
  receiver uuid;
  sender_name text;
begin
  update public.message_threads set last_message_at = new.created_at where id = new.thread_id
    returning * into thread;
  if thread.staff_side then
    if new.sender_id is not null then
      return null;
    end if;
    receiver := thread.member_a;
    sender_name := 'Kingdom Connect';
  else
    receiver := case when thread.member_a = new.sender_id then thread.member_b else thread.member_a end;
    sender_name := coalesce((select p.full_name from public.profiles p where p.member_id = new.sender_id), '');
  end if;
  if not exists (select 1 from public.notifications n
                 where n.member_id = receiver and n.kind = 'C3'
                   and n.payload ->> 'thread_id' = new.thread_id::text
                   and n.created_at > coalesce((select r.last_read_at from public.thread_reads r
                                                where r.thread_id = new.thread_id and r.member_id = receiver),
                                               '-infinity')) then
    perform private.notify(receiver, 'C3', jsonb_build_object('name', sender_name, 'thread_id', new.thread_id::text));
  end if;
  return null;
end;
$$;

-- Responding to an admin post opens its staff thread.
create function private.open_staff_thread() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.opportunities o where o.id = new.opportunity_id and o.poster_staff_id is not null) then
    insert into public.message_threads (member_a, opportunity_id, staff_side)
    values (new.member_id, new.opportunity_id, true)
    on conflict do nothing;
  end if;
  return null;
end;
$$;
create trigger open_staff_thread after insert on public.responses
  for each row execute function private.open_staff_thread();

insert into public.message_threads (member_a, opportunity_id, staff_side)
select r.member_id, r.opportunity_id, true
from public.responses r join public.opportunities o on o.id = r.opportunity_id
where o.poster_staff_id is not null and r.status in ('new', 'shortlisted')
on conflict do nothing;

-- A23 and the staff inbox: send as the staff side. Staff messages may not hold contact details.
create function access.send_staff_message(thread uuid, body text, with_file boolean default false)
returns table (result text, message_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  clean text := btrim(coalesce(body, ''));
  saved uuid;
begin
  if not (select access.is_staff())
     or not exists (select 1 from public.message_threads t where t.id = thread and t.staff_side) then
    return query select 'not_found'::text, null::uuid; return;
  end if;
  if clean = '' and not with_file then
    return query select 'empty'::text, null::uuid; return;
  end if;
  if char_length(clean) > 4000 then
    return query select 'too_long'::text, null::uuid; return;
  end if;
  if not access.can_send(thread) then
    return query select 'closed'::text, null::uuid; return;
  end if;
  if private.holds_contact_details(jsonb_build_object('body', clean)) then
    return query select 'contact_details'::text, null::uuid; return;
  end if;
  insert into public.messages (thread_id, sender_id, body) values (thread, null, clean) returning id into saved;
  insert into private.staff_message_senders (message_id, staff_id) values (saved, auth.uid());
  return query select 'ok'::text, saved;
end;
$$;

create function access.mark_staff_thread_read(thread uuid) returns void
language sql volatile security definer set search_path = '' as $$
  update public.message_threads set staff_read_at = clock_timestamp()
  where id = thread and staff_side and (select access.is_staff());
$$;

-- The shared staff inbox, newest first: threads with at least one message.
create function access.staff_threads()
returns table (thread_id uuid, member_id uuid, member_name text, username text, opportunity_id uuid,
               opportunity_title text, response_status text, last_body text, last_deleted boolean,
               last_from_member boolean, last_message_at timestamptz, unread boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.member_a, coalesce(p.full_name, ''), m.username, t.opportunity_id, o.title, r.status,
         last.body, last.deleted_at is not null, last.sender_id is not null, t.last_message_at,
         exists (select 1 from public.messages ms
                 where ms.thread_id = t.id and ms.sender_id is not null and ms.deleted_at is null
                   and ms.created_at > coalesce(t.staff_read_at, '-infinity'))
  from public.message_threads t
  join public.members m on m.id = t.member_a
  join public.opportunities o on o.id = t.opportunity_id
  left join public.profiles p on p.member_id = t.member_a
  left join public.responses r on r.opportunity_id = t.opportunity_id and r.member_id = t.member_a
  cross join lateral (select ms.body, ms.deleted_at, ms.sender_id from public.messages ms
                      where ms.thread_id = t.id order by ms.created_at desc limit 1) last
  where t.staff_side and (select access.is_staff())
  order by t.last_message_at desc;
$$;

create function access.staff_unread_thread_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from access.staff_threads() t where t.unread;
$$;

-- One staff thread: who it is with, the post, the response status and whether staff can send now.
create function access.staff_thread(thread uuid)
returns table (member_id uuid, member_name text, username text, opportunity_id uuid, opportunity_title text,
               response_status text, can_send boolean)
language sql stable security definer set search_path = '' as $$
  select t.member_a, coalesce(p.full_name, ''), m.username, t.opportunity_id, o.title, r.status,
         access.can_send(t.id)
  from public.message_threads t
  join public.members m on m.id = t.member_a
  join public.opportunities o on o.id = t.opportunity_id
  left join public.profiles p on p.member_id = t.member_a
  left join public.responses r on r.opportunity_id = t.opportunity_id and r.member_id = t.member_a
  where t.id = thread and t.staff_side and (select access.is_staff());
$$;

-- Which staff account sent each staff message in a thread. Staff only.
create function access.staff_message_senders(thread uuid)
returns table (message_id uuid, staff_name text)
language sql stable security definer set search_path = '' as $$
  select s.message_id, st.full_name
  from private.staff_message_senders s
  join public.messages m on m.id = s.message_id
  join public.staff st on st.id = s.staff_id
  where m.thread_id = thread and (select access.is_staff());
$$;

revoke all on function access.staff_thread_open(uuid), access.sent_by_me(uuid),
  access.send_staff_message(uuid, text, boolean), access.mark_staff_thread_read(uuid), access.staff_threads(),
  access.staff_unread_thread_count(), access.staff_thread(uuid), access.staff_message_senders(uuid)
  from public, anon;
grant execute on function access.staff_thread_open(uuid), access.sent_by_me(uuid),
  access.send_staff_message(uuid, text, boolean), access.mark_staff_thread_read(uuid), access.staff_threads(),
  access.staff_unread_thread_count(), access.staff_thread(uuid), access.staff_message_senders(uuid)
  to authenticated;

create function public.send_staff_message(thread uuid, body text, with_file boolean default false)
returns table (result text, message_id uuid)
language sql volatile security invoker set search_path = '' as $$
  select * from access.send_staff_message(thread, body, with_file);
$$;
create function public.mark_staff_thread_read(thread uuid) returns void
language sql volatile security invoker set search_path = '' as $$ select access.mark_staff_thread_read(thread); $$;
create function public.staff_threads()
returns table (thread_id uuid, member_id uuid, member_name text, username text, opportunity_id uuid,
               opportunity_title text, response_status text, last_body text, last_deleted boolean,
               last_from_member boolean, last_message_at timestamptz, unread boolean)
language sql stable security invoker set search_path = '' as $$ select * from access.staff_threads(); $$;
create function public.staff_unread_thread_count() returns int
language sql stable security invoker set search_path = '' as $$ select access.staff_unread_thread_count(); $$;
create function public.staff_thread(thread uuid)
returns table (member_id uuid, member_name text, username text, opportunity_id uuid, opportunity_title text,
               response_status text, can_send boolean)
language sql stable security invoker set search_path = '' as $$ select * from access.staff_thread(thread); $$;
create function public.staff_message_senders(thread uuid)
returns table (message_id uuid, staff_name text)
language sql stable security invoker set search_path = '' as $$ select * from access.staff_message_senders(thread); $$;

revoke all on function public.send_staff_message(uuid, text, boolean), public.mark_staff_thread_read(uuid),
  public.staff_threads(), public.staff_unread_thread_count(), public.staff_thread(uuid),
  public.staff_message_senders(uuid) from public, anon;
grant execute on function public.send_staff_message(uuid, text, boolean), public.mark_staff_thread_read(uuid),
  public.staff_threads(), public.staff_unread_thread_count(), public.staff_thread(uuid),
  public.staff_message_senders(uuid) to authenticated;
