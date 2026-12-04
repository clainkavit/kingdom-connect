begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- O29 (#412): every Administrator reads and decides the responses to admin posts, never to a member's post.

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000029' || k)::uuid, 'apr' || k || '@test.invalid'
from unnest(array['01', '02', '03', 'a1', 'a2']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000002901', 'apr_poster', 'approved'),
  ('00000000-0000-0000-0000-000000002902', 'apr_applicant', 'approved'),
  ('00000000-0000-0000-0000-000000002903', 'apr_second', 'approved');
insert into public.profiles (member_id, full_name) values
  ('00000000-0000-0000-0000-000000002901', 'Poster Member'),
  ('00000000-0000-0000-0000-000000002902', 'Applicant Member'),
  ('00000000-0000-0000-0000-000000002903', 'Second Member');
insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000029a1', 'Posting Admin', 'admin', true),
  ('00000000-0000-0000-0000-0000000029a2', 'Other Admin', 'admin', true);

insert into public.opportunities (poster_member_id, poster_staff_id, type, title, employment_type, region_id, remote,
                                  sector_id, description, closing_at, status, published_at)
select poster, staff, 'job', title, 'full_time', (select id from public.regions where name_en = 'Mwanza'), false,
       (select id from public.sectors order by name_en limit 1), repeat('A fair description of the work to do. ', 4),
       private.tanzania_today() + 20, 'published', now()
from (values
  ('00000000-0000-0000-0000-000000002901'::uuid, null::uuid, 'APR member job'),
  (null, '00000000-0000-0000-0000-0000000029a1'::uuid, 'APR admin job')) v (poster, staff, title);
create temp table posts as select title, id from public.opportunities where title like 'APR %';
grant select on pg_temp.posts to authenticated;

insert into public.responses (opportunity_id, member_id, kind, note, attachment_path)
select p.id, m, 'application', 'I can do this work.', case when m = '00000000-0000-0000-0000-000000002902'::uuid
  and p.title = 'APR admin job' then '00000000-0000-0000-0000-000000002902/apr-cv.pdf' end
from pg_temp.posts p,
     unnest(array['00000000-0000-0000-0000-000000002902', '00000000-0000-0000-0000-000000002903']::uuid[]) m;
create temp table answers as
  select r.id, p.title, r.member_id from public.responses r join pg_temp.posts p on p.id = r.opportunity_id;
grant select on pg_temp.answers to authenticated;

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000029' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;
create function pg_temp.answer(post text, who text) returns uuid language sql as $$
  select id from pg_temp.answers where title = post and member_id = ('00000000-0000-0000-0000-0000000029' || who)::uuid;
$$;
create function pg_temp.post(post text) returns uuid language sql as $$ select id from pg_temp.posts where title = post; $$;

set local role authenticated;
select pg_temp.login('a2');
select is((select count(*)::int from public.responses_for_post(pg_temp.post('APR admin job'))), 2,
  'an Administrator who did not post it reads every response to an admin post');
select is((select count(*)::int from public.responses_for_post(pg_temp.post('APR member job'))), 0,
  'but nothing on a member''s post');
select ok(access.response_file_readable('00000000-0000-0000-0000-000000002902/apr-cv.pdf'),
  'and opens the CV sent with a response to an admin post');
select is(public.set_response_status(pg_temp.answer('APR member job', '02'), 'shortlisted'), 'not_found',
  'staff cannot decide a response to a member''s post');
select is(public.mark_hired(pg_temp.answer('APR admin job', '02')), 'not_allowed', 'Hired needs a shortlist first');
select is(public.set_response_status(pg_temp.answer('APR admin job', '02'), 'shortlisted'), 'ok',
  'staff shortlist a response to an admin post');
select is(public.set_response_status(pg_temp.answer('APR admin job', '03'), 'declined'), 'ok', 'and decline one');
select is(public.mark_hired(pg_temp.answer('APR admin job', '02')), 'ok', 'then mark the shortlisted one Hired');
select is(public.set_response_status(pg_temp.answer('APR admin job', '02'), 'declined'), 'not_allowed',
  'a Hired response is final');

select pg_temp.login('01');
select is((select count(*)::int from public.responses_for_post(pg_temp.post('APR admin job'))), 0,
  'a member never reads the responses to an admin post');
select is(public.set_response_status(pg_temp.answer('APR admin job', '03'), 'shortlisted'), 'not_found',
  'or decides them');
select is(public.mark_hired(pg_temp.answer('APR admin job', '03')), 'not_found', 'or marks them Hired');

reset role;
select is((select status from public.responses where id = pg_temp.answer('APR admin job', '02')), 'hired',
  'the response is Hired');
select is((select array_agg(kind order by kind) from public.notifications
           where member_id = '00000000-0000-0000-0000-000000002902'), array['O15', 'O3'],
  'the member got Shortlisted (O3) and then Chosen (O15)');
select is((select count(*)::int from public.engagements where response_id = pg_temp.answer('APR admin job', '02')), 0,
  'no work record, so no rating between staff and a member');
select is((select count(*)::int from private.audit_log
           where target_type = 'responses' and actor_staff_id = '00000000-0000-0000-0000-0000000029a2'
             and target_id in (select id from pg_temp.answers)), 3,
  'every staff decision is in the audit log under the staff account');

select * from finish();
rollback;
