-- R32 (#410): the admin Members page (A09). Staff search any member, open their account, history, reports and
-- suspensions, reveal phone and email one member at a time (audit logged), and suspend outside a report case.
-- Nothing here returns the investor flag, the ID number or the verification photos.

create function access.admin_member_search(query text, status_filter text, page int)
returns table (member_id uuid, full_name text, username text, status text, level int, region_en text,
               region_sw text, joined_at timestamptz, total int)
language sql stable security definer set search_path = '' as $$
  with found as (
    select m.id, p.full_name, m.username::text as username, m.status, m.created_at,
           r.name_en, r.name_sw
    from public.members m
    left join public.profiles p on p.member_id = m.id
    left join public.regions r on r.id = p.region_id
    where (select access.is_staff())
      and m.status <> 'deleted'
      and (status_filter is null
           or status_filter = 'verified' and m.status = 'approved'
           or status_filter = 'waiting' and m.status = 'pending'
           or status_filter = 'rejected' and m.status = 'rejected'
           or status_filter = 'suspended' and (m.status = 'suspended' or m.posting_suspended_until is not null))
      and (nullif(btrim(coalesce(query, '')), '') is null
           or strpos(lower(coalesce(p.full_name, '')), lower(btrim(query))) > 0
           or strpos(lower(m.username::text), lower(btrim(query))) > 0)
  )
  select f.id, f.full_name, f.username, f.status,
         coalesce((select max(v.level) from public.verification_requests v
                   left join public.businesses b on b.id = v.business_id
                   where v.member_id = f.id and v.status = 'approved'
                     and (v.business_id is null or b.status = 'approved')),
                  case when f.status in ('approved', 'suspended') then 1 else 0 end),
         f.name_en, f.name_sw, f.created_at, (count(*) over ())::int
  from found f
  order by f.created_at desc, f.id
  limit 20 offset greatest(coalesce(page, 0), 0) * 20;
$$;

create function access.admin_member(member uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'member_id', m.id,
    'full_name', p.full_name,
    'username', m.username::text,
    'status', m.status,
    'posting_paused', m.posting_suspended_until is not null,
    'level', coalesce((select max(v.level) from public.verification_requests v
                       left join public.businesses b on b.id = v.business_id
                       where v.member_id = m.id and v.status = 'approved'
                         and (v.business_id is null or b.status = 'approved')),
                      case when m.status in ('approved', 'suspended') then 1 else 0 end),
    'region_en', r.name_en, 'region_sw', r.name_sw,
    'district_en', d.name_en, 'district_sw', d.name_sw,
    'joined_at', m.created_at,
    'approved_at', m.approved_at,
    'verifications', coalesce((
      select jsonb_agg(jsonb_build_object(
               'request_id', v.id, 'level', v.level, 'status', v.status, 'business', v.business_id is not null,
               'reason', v.reason, 'reviewer', s.full_name, 'submitted_at', v.submitted_at,
               'decided_at', v.decided_at) order by v.submitted_at desc nulls last)
      from public.verification_requests v left join public.staff s on s.id = v.reviewer_id
      where v.member_id = m.id), '[]'::jsonb),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
               'reference_no', rp.reference_no, 'target_type', rp.target_type, 'reason', rp.reason,
               'status', rp.status, 'reported_at', rp.created_at, 'decided_at', rp.decided_at)
             order by rp.created_at desc)
      from public.reports rp where rp.subject_id = m.id), '[]'::jsonb),
    'actions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'action', a.action, 'note', a.note, 'member_message', a.member_message,
               'automatic', a.automatic, 'staff', s.full_name, 'at', a.created_at)
             order by a.created_at desc)
      from public.moderation_actions a join public.staff s on s.id = a.staff_id
      where a.subject_id = m.id), '[]'::jsonb))
  from public.members m
  left join public.profiles p on p.member_id = m.id
  left join public.regions r on r.id = p.region_id
  left join public.districts d on d.id = p.district_id
  where m.id = member and m.status <> 'deleted' and (select access.is_staff());
$$;

create function access.admin_member_contact(member uuid) returns table (phone text, email text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not (select access.is_staff()) then
    return;
  end if;
  if not exists (select 1 from public.members m where m.id = member and m.status <> 'deleted') then
    return;
  end if;
  insert into private.audit_log (actor_staff_id, action, target_type, target_id)
  values (auth.uid(), 'member.contact_revealed', 'members', member);
  return query select nullif(mp.phone, ''), mp.email::text
               from public.member_private mp where mp.member_id = member;
end;
$$;

create function access.suspend_member(member uuid, action text, note text, member_message text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  clean_note text := nullif(btrim(coalesce(note, '')), '');
  message text := nullif(btrim(coalesce(member_message, '')), '');
  target public.members;
begin
  if not (select access.is_staff()) then
    return 'not_staff';
  end if;
  if suspend_member.action not in ('suspend_posting', 'suspend_account') then
    return 'invalid_action';
  end if;
  if clean_note is null then
    return 'note_required';
  end if;
  if message is null then
    return 'message_required';
  end if;
  if char_length(clean_note) > 2000 or char_length(message) > 500 then
    return 'too_long';
  end if;
  select * into target from public.members m where m.id = member for update;
  if not found or target.status = 'deleted' then
    return 'not_found';
  end if;
  if target.status <> 'approved' then
    return 'not_approved';
  end if;
  if suspend_member.action = 'suspend_posting' and target.posting_suspended_until is not null then
    return 'already_paused';
  end if;
  perform private.moderate(auth.uid(), member, suspend_member.action, clean_note, message);
  return 'ok';
end;
$$;

revoke all on function access.admin_member_search(text, text, int), access.admin_member(uuid),
  access.admin_member_contact(uuid), access.suspend_member(uuid, text, text, text) from public, anon;
grant execute on function access.admin_member_search(text, text, int), access.admin_member(uuid),
  access.admin_member_contact(uuid), access.suspend_member(uuid, text, text, text) to authenticated;

create function public.admin_member_search(query text default null, status_filter text default null,
                                           page int default 0)
returns table (member_id uuid, full_name text, username text, status text, level int, region_en text,
               region_sw text, joined_at timestamptz, total int)
language sql stable security invoker set search_path = '' as $$
  select * from access.admin_member_search(query, status_filter, page);
$$;
create function public.admin_member(member uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$ select access.admin_member(member); $$;
create function public.admin_member_contact(member uuid) returns table (phone text, email text)
language sql volatile security invoker set search_path = '' as $$
  select * from access.admin_member_contact(member);
$$;
create function public.suspend_member(member uuid, action text, note text, member_message text) returns text
language sql volatile security invoker set search_path = '' as $$
  select access.suspend_member(member, action, note, member_message);
$$;

revoke all on function public.admin_member_search(text, text, int), public.admin_member(uuid),
  public.admin_member_contact(uuid), public.suspend_member(uuid, text, text, text) from public, anon;
grant execute on function public.admin_member_search(text, text, int), public.admin_member(uuid),
  public.admin_member_contact(uuid), public.suspend_member(uuid, text, text, text) to authenticated;
