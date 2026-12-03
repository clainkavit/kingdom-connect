begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- O30 (#413): a thread about an admin post between the responding member and the staff side, shown to the member
-- as Kingdom Connect. Members here have accepted the current legal texts; that rule is tested in
-- legal_on_server.test.sql.
create or replace function access.accepted_terms_and_privacy() returns boolean language sql stable as 'select true';

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000030' || k)::uuid, 'stt' || k || '@test.invalid'
from unnest(array['01', '02', '03', 'a1', 'a2']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000003001', 'stt_poster', 'approved'),
  ('00000000-0000-0000-0000-000000003002', 'stt_applicant', 'approved'),
  ('00000000-0000-0000-0000-000000003003', 'stt_second', 'approved');
insert into public.profiles (member_id, full_name) values
  ('00000000-0000-0000-0000-000000003001', 'Poster Member'),
  ('00000000-0000-0000-0000-000000003002', 'Applicant Member'),
  ('00000000-0000-0000-0000-000000003003', 'Second Member');
insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000030a1', 'Posting Admin', 'admin', true),
  ('00000000-0000-0000-0000-0000000030a2', 'Other Admin', 'admin', true);

insert into public.opportunities (poster_member_id, poster_staff_id, type, title, employment_type, region_id, remote,
                                  sector_id, description, closing_at, status, published_at)
select poster, staff, 'job', title, 'full_time', (select id from public.regions where name_en = 'Mwanza'), false,
       (select id from public.sectors order by name_en limit 1), repeat('A fair description of the work to do. ', 4),
       private.tanzania_today() + 20, 'published', now()
from (values
  ('00000000-0000-0000-0000-000000003001'::uuid, null::uuid, 'STT member job'),
  (null, '00000000-0000-0000-0000-0000000030a1'::uuid, 'STT admin job')) v (poster, staff, title);
create temp table posts as select title, id from public.opportunities where title like 'STT %';
grant select on pg_temp.posts to authenticated;

insert into public.responses (opportunity_id, member_id, kind, note)
select p.id, m, 'application', 'I can do this work.'
from pg_temp.posts p,
     unnest(array['00000000-0000-0000-0000-000000003002', '00000000-0000-0000-0000-000000003003']::uuid[]) m;

insert into public.message_threads (member_a, member_b, opportunity_id)
values ('00000000-0000-0000-0000-000000003001', '00000000-0000-0000-0000-000000003002',
        (select id from pg_temp.posts where title = 'STT member job'));
create temp table threads as
  select t.id, t.member_a as member, t.staff_side, p.title from public.message_threads t
  join pg_temp.posts p on p.id = t.opportunity_id;
grant select on pg_temp.threads to authenticated;
insert into public.messages (thread_id, sender_id, body)
select id, '00000000-0000-0000-0000-000000003001', 'Between two members only.'
from pg_temp.threads where not staff_side;

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000030' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;
create function pg_temp.staff_thread(who text) returns uuid language sql as $$
  select id from pg_temp.threads where staff_side and member = ('00000000-0000-0000-0000-0000000030' || who)::uuid;
$$;
create function pg_temp.post_id(post text) returns uuid language sql as $$
  select id from pg_temp.posts where title = post;
$$;
create function pg_temp.member_thread() returns uuid language sql as $$
  select id from pg_temp.threads where not staff_side;
$$;

select is((select count(*)::int from pg_temp.threads where staff_side and title = 'STT admin job'), 2,
  'responding to an admin post opens a staff thread for each member');
select is((select count(*)::int from pg_temp.threads where staff_side and title = 'STT member job'), 0,
  'responding to a member''s post opens none');

set local role authenticated;
select pg_temp.login('a2');
select is((select count(*)::int from public.staff_threads() where opportunity_title like 'STT %'), 0,
  'the staff inbox lists only threads with messages');
select is((select result from public.send_staff_message(pg_temp.staff_thread('02'), 'Can you start on Monday?')),
  'ok', 'any Administrator sends on a staff thread');
select is((select result from public.send_staff_message(pg_temp.staff_thread('02'), 'Call us on 0712 345 678')),
  'contact_details', 'a staff message with contact details is refused');
select is((select result from public.send_staff_message(pg_temp.member_thread(), 'Hello')), 'not_found',
  'staff cannot send on a thread between members');
select is((select count(*)::int from public.messages where thread_id = pg_temp.member_thread()), 0,
  'or read one that is not reported');

select pg_temp.login('02');
select is((select count(*)::int from public.messages
           where thread_id = pg_temp.staff_thread('02') and sender_id is null), 1,
  'the member reads the staff message, which carries no sender');
select throws_ok('select * from private.staff_message_senders', '42501', null,
  'the member cannot read who on the staff side sent it');
select is((select count(*)::int from public.staff_message_senders(pg_temp.staff_thread('02'))), 0,
  'nor through the staff function');
select is((select count(*)::int from public.my_threads() where thread_id = pg_temp.staff_thread('02')
           and other_id is null and full_name is null and unread and opportunity_title = 'STT admin job'), 1,
  'the inbox shows the thread with no other member, unread, about the post');
select is(public.opportunity_thread(pg_temp.post_id('STT admin job')), pg_temp.staff_thread('02'),
  'the Message button on the response finds the staff thread');
select lives_ok(format('insert into public.messages (thread_id, body) values (%L, %L)',
                       pg_temp.staff_thread('02'), 'Yes, Monday works. My number is 0712 345 678.'),
  'the member replies, and member messages are not screened');
select is((select count(*)::int from public.staff_threads()), 0, 'a member never reads the staff inbox');

select pg_temp.login('03');
select is((select count(*)::int from public.messages where thread_id = pg_temp.staff_thread('02')), 0,
  'another member cannot read the thread');

select pg_temp.login('a1');
select is((select count(*)::int from public.staff_threads()
           where unread and last_from_member and opportunity_title like 'STT %'), 1,
  'the other Administrator sees the reply waiting in the shared inbox');
select is((select array_agg(staff_name) from public.staff_message_senders(pg_temp.staff_thread('02'))),
  array['Other Admin'], 'staff see which staff account sent each staff message');
select ok(public.staff_unread_thread_count() >= 1, 'the menu count includes the thread waiting');
do $$ begin perform public.mark_staff_thread_read(pg_temp.staff_thread('02')); end $$;
select is((select unread from public.staff_threads() where thread_id = pg_temp.staff_thread('02')), false,
  'opening it clears it for the whole staff side');
select is(public.set_response_status((select id from public.responses
                                      where member_id = '00000000-0000-0000-0000-000000003002'
                                        and opportunity_id = pg_temp.post_id('STT admin job')), 'declined'),
  'ok', 'staff decline the response');
select is((select result from public.send_staff_message(pg_temp.staff_thread('02'), 'Thank you.')), 'closed',
  'and the thread is read-only for staff');

select pg_temp.login('02');
select throws_ok(format('insert into public.messages (thread_id, body) values (%L, %L)',
                        pg_temp.staff_thread('02'), 'Why?'), '42501', null, 'and for the member');

reset role;
select is((select array_agg(payload ->> 'name') from public.notifications
           where member_id = '00000000-0000-0000-0000-000000003002' and kind = 'C3'
             and payload ->> 'thread_id' = pg_temp.staff_thread('02')::text), array['Kingdom Connect'],
  'the member was told of a new message from Kingdom Connect');
select is((select count(*)::int from public.notifications
           where kind = 'C3' and payload ->> 'thread_id' = pg_temp.staff_thread('02')::text), 1,
  'the member''s reply sends no message notice to any member');

select * from finish();
rollback;
