begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000005101', 'idle.member@example.test'),
  ('00000000-0000-0000-0000-000000005102', 'idle.staff@example.test'),
  ('00000000-0000-0000-0000-000000005103', 'other.member@example.test');
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000005101', 'idle.member', 'approved'),
  ('00000000-0000-0000-0000-000000005103', 'other.member', 'approved');
insert into public.staff (id, full_name, role, active)
  values ('00000000-0000-0000-0000-000000005102', 'Idle Staff', 'admin', true);

-- 01: a member signed in 25 hours ago, untouched. 02: a member signed in 23 hours ago.
-- 03: staff signed in 40 minutes ago. 04: staff signed in 3 hours ago, renewed 10 minutes ago.
-- 05: a member signed in 3 days ago who used the app 1 hour ago. 06: another member's session.
insert into auth.sessions (id, user_id, created_at, updated_at, refreshed_at) values
  ('00000000-0000-0000-0000-00000000a101', '00000000-0000-0000-0000-000000005101', now() - interval '25 hours', now() - interval '25 hours', null),
  ('00000000-0000-0000-0000-00000000a102', '00000000-0000-0000-0000-000000005101', now() - interval '23 hours', now() - interval '23 hours', null),
  ('00000000-0000-0000-0000-00000000a103', '00000000-0000-0000-0000-000000005102', now() - interval '40 minutes', now() - interval '40 minutes', null),
  ('00000000-0000-0000-0000-00000000a104', '00000000-0000-0000-0000-000000005102', now() - interval '3 hours', now(), (now() - interval '10 minutes') at time zone 'UTC'),
  ('00000000-0000-0000-0000-00000000a105', '00000000-0000-0000-0000-000000005101', now() - interval '3 days', now() - interval '3 days', null),
  ('00000000-0000-0000-0000-00000000a106', '00000000-0000-0000-0000-000000005103', now(), now(), null);
insert into private.session_activity (session_id, last_seen)
  values ('00000000-0000-0000-0000-00000000a105', now() - interval '1 hour');

create function pg_temp.hook(who text, sid text) returns jsonb language sql as $$
  select private.custom_access_token_hook(json_build_object(
    'user_id', '00000000-0000-0000-0000-0000000051' || who,
    'claims', json_build_object('session_id', '00000000-0000-0000-0000-00000000a1' || sid))::jsonb);
$$;
create function pg_temp.login(who text, sid text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000051' || who, 'role', 'authenticated',
    'session_id', '00000000-0000-0000-0000-00000000a1' || sid)::text, true);
$$;

select is(pg_temp.hook('01', '01') -> 'error' ->> 'message', 'session_idle',
  'a member session idle for 25 hours is not renewed');
select is((pg_temp.hook('01', '01') -> 'error' ->> 'http_code')::int, 401, 'and the refusal is a 401');
select is(pg_temp.hook('01', '02') -> 'claims' ->> 'user_status', 'approved',
  'a member session idle for 23 hours is renewed');
select is(pg_temp.hook('02', '03') -> 'error' ->> 'message', 'session_idle',
  'a staff session idle for 40 minutes is not renewed');
select is(pg_temp.hook('02', '04') -> 'claims' ->> 'user_status', 'staff',
  'a staff session renewed 10 minutes ago is renewed again');
select is(pg_temp.hook('01', '05') -> 'claims' ->> 'user_status', 'approved',
  'a session used an hour ago counts from that use, not from the sign-in');

set local role authenticated;

select pg_temp.login('01', '02');
select is(public.touch_session(), 'ok', 'a member marks their own session as used');
reset role;
select ok((select now() - last_seen < interval '1 minute' from private.session_activity
           where session_id = '00000000-0000-0000-0000-00000000a102'), 'and the time is recorded');
set local role authenticated;

select pg_temp.login('01', '06');
select is(public.touch_session(), 'not_found', 'nobody marks another member''s session');

select pg_temp.login('01', '01');
select is(public.touch_session(), 'idle', 'a session already past its limit cannot be revived');

reset role;
select is(pg_temp.hook('01', '01') -> 'error' ->> 'message', 'session_idle',
  'so it is still not renewed after that attempt');

select * from finish();
rollback;
