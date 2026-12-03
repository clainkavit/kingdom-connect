begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000032' || k)::uuid, 'am' || k || '@test.invalid'
from unnest(array['01', '02', '03', '04', '05', 'a1']) k;
insert into public.members (id, username, status, created_at) values
  ('00000000-0000-0000-0000-000000003201', 'am_asha', 'approved', now() - interval '5 days'),
  ('00000000-0000-0000-0000-000000003202', 'am_baraka', 'pending', now() - interval '4 days'),
  ('00000000-0000-0000-0000-000000003203', 'am_chausiku', 'rejected', now() - interval '3 days'),
  ('00000000-0000-0000-0000-000000003204', 'am_deo', 'suspended', now() - interval '2 days'),
  ('00000000-0000-0000-0000-000000003205', 'am_gone', 'deleted', now() - interval '1 day');
insert into public.staff (id, full_name, role, active)
  values ('00000000-0000-0000-0000-0000000032a1', 'Members Desk', 'admin', true);
insert into public.member_private (member_id, phone, email, language)
select ('00000000-0000-0000-0000-0000000032' || k)::uuid, '+2557130009' || k, 'am' || k || '@test.invalid', 'en'
from unnest(array['01', '02', '03', '04', '05']) k;
insert into public.profiles (member_id, full_name, region_id) values
  ('00000000-0000-0000-0000-000000003201', 'Asha Mwakalinga', (select id from public.regions order by name_en limit 1)),
  ('00000000-0000-0000-0000-000000003202', 'Baraka Juma', null),
  ('00000000-0000-0000-0000-000000003203', 'Chausiku Ali', null),
  ('00000000-0000-0000-0000-000000003204', 'Deo Mushi', null),
  ('00000000-0000-0000-0000-000000003205', 'Gone Member', null);
insert into public.verification_requests (member_id, level, status, reason, submitted_at, decided_at, reviewer_id)
  values ('00000000-0000-0000-0000-000000003201', 1, 'approved', null, now() - interval '5 days', now(),
          '00000000-0000-0000-0000-0000000032a1'),
         ('00000000-0000-0000-0000-000000003203', 1, 'rejected', 'The ID photo is not readable',
          now() - interval '3 days', now(), '00000000-0000-0000-0000-0000000032a1');

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000032' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;
create function pg_temp.names(query text default null, status_filter text default null) returns text
language sql as $$
  select coalesce(string_agg(username, ',' order by joined_at desc), '')
  from public.admin_member_search(query, status_filter, 0) where username like 'am\_%';
$$;

set local role authenticated;

select pg_temp.login('01');
select is(pg_temp.names(), '', 'a member cannot search members');
select is(public.admin_member('00000000-0000-0000-0000-000000003202'), null, 'nor open one');
select is((select count(*)::int from public.admin_member_contact('00000000-0000-0000-0000-000000003202')), 0,
  'nor reveal contact details');
select is(public.suspend_member('00000000-0000-0000-0000-000000003202', 'suspend_account', 'x', 'y'), 'not_staff',
  'nor suspend anyone');

select pg_temp.login('a1');
select is(pg_temp.names(), 'am_deo,am_chausiku,am_baraka,am_asha', 'staff list every member but the deleted, newest first');
select is(pg_temp.names('mwakal'), 'am_asha', 'search matches the full name');
select is(pg_temp.names('AM_BAR'), 'am_baraka', 'and the username, ignoring case');
select is(pg_temp.names('%'), '', 'a percent sign is matched as text, not as a wildcard');
select is(pg_temp.names(null, 'verified'), 'am_asha', 'Verified is approved members');
select is(pg_temp.names(null, 'waiting'), 'am_baraka', 'Waiting is pending applications');
select is(pg_temp.names(null, 'rejected'), 'am_chausiku', 'Rejected');
select is(pg_temp.names(null, 'suspended'), 'am_deo', 'Suspended');
select is((select level from public.admin_member_search('am_asha', null, 0)), 1, 'each row carries the level');
select is((select level from public.admin_member_search('am_deo', null, 0)), 1,
  'a suspended member approved without a request record still counts as Level 1');
select is((select level from public.admin_member_search('am_baraka', null, 0)), 0, 'a waiting applicant is Level 0');
select ok((select bool_and(total >= 4) from public.admin_member_search('am_', null, 0)), 'and the total for paging');

select is(public.admin_member('00000000-0000-0000-0000-000000003203')->>'username', 'am_chausiku',
  'staff open a member');
select is(public.admin_member('00000000-0000-0000-0000-000000003203')->'verifications'->0->>'reason',
  'The ID photo is not readable', 'with each verification decision and its reason');
select is(public.admin_member('00000000-0000-0000-0000-000000003203')->'verifications'->0->>'reviewer',
  'Members Desk', 'and who decided it');
select is(public.admin_member('00000000-0000-0000-0000-000000003205'), null, 'a deleted member does not open');
select ok(not (public.admin_member('00000000-0000-0000-0000-000000003201')::text ~ '(phone|email|investor|id_)'),
  'the member page carries no phone, email, investor flag or ID data');

reset role;
select is((select count(*)::int from private.audit_log where action = 'member.contact_revealed'
                                                         and target_id = '00000000-0000-0000-0000-000000003201'), 0,
  'nothing revealed yet');
set local role authenticated;
select is((select phone || ' ' || email from public.admin_member_contact('00000000-0000-0000-0000-000000003201')),
  '+255713000901 am01@test.invalid', 'Show contact returns phone and email');
reset role;
select is((select count(*)::int from private.audit_log
           where action = 'member.contact_revealed' and target_id = '00000000-0000-0000-0000-000000003201'
             and actor_staff_id = '00000000-0000-0000-0000-0000000032a1'), 1, 'and writes who revealed it to the audit log');
set local role authenticated;

select is(public.suspend_member('00000000-0000-0000-0000-000000003201', 'suspend_posting', ' ', 'Paused'),
  'note_required', 'suspending needs a note');
select is(public.suspend_member('00000000-0000-0000-0000-000000003201', 'suspend_posting', 'Fake posts', ''),
  'message_required', 'and a message to the member');
select is(public.suspend_member('00000000-0000-0000-0000-000000003202', 'suspend_account', 'n', 'm'),
  'not_approved', 'only an approved member can be suspended');
select is(public.suspend_member('00000000-0000-0000-0000-000000003201', 'suspend_posting', 'Fake posts',
  'Your posting is paused.'), 'ok', 'staff pause posting');
select is(public.suspend_member('00000000-0000-0000-0000-000000003201', 'suspend_posting', 'again', 'again'),
  'already_paused', 'once');
select is((select action || ' ' || note from public.moderation_actions
           where subject_id = '00000000-0000-0000-0000-000000003201'),
  'suspend_posting Fake posts', 'recorded as a moderation action with the note');

select * from finish();
rollback;
