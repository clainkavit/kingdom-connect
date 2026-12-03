begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

-- R33 (#407): whether the photo checks ran is the only thing stored, and only staff read it.

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000003301', 'checked@example.test'),
  ('00000000-0000-0000-0000-000000003302', 'half.checked@example.test'),
  ('00000000-0000-0000-0000-000000003303', 'old.draft@example.test'),
  ('00000000-0000-0000-0000-000000003304', 'photo.staff@example.test');
insert into public.members (id, username, status)
select id, 'photo_check_' || right(id::text, 2), 'pending'
from auth.users where id::text like '00000000-0000-0000-0000-0000000033%' and id::text <> '00000000-0000-0000-0000-000000003304';
insert into public.member_private (member_id, email, phone)
select id, 'pc' || right(id::text, 2) || '@example.test', '+2557120033' || right(id::text, 2)
from public.members where id::text like '00000000-0000-0000-0000-0000000033%';
insert into public.staff (id, full_name, role, active)
  values ('00000000-0000-0000-0000-000000003304', 'Photo Staff', 'admin', true);
insert into public.legal_acceptances (member_id, legal_text_id, context_type)
select m.id, access.current_legal_text_id(k), 'registration'
from public.members m, unnest(array['terms', 'privacy']) k
where m.id::text like '00000000-0000-0000-0000-0000000033%' and access.current_legal_text_id(k) is not null;
do $$ begin
  perform private.set_identity(id, 'passport', 'PC' || right(id::text, 4))
  from public.members where id::text like '00000000-0000-0000-0000-0000000033%';
end $$;
insert into storage.objects (bucket_id, name)
select 'identity-documents', id::text || '/' || part
from public.members, unnest(array['face', 'id']) part where id::text like '00000000-0000-0000-0000-0000000033%';

insert into public.registration_drafts (member_id, step, data)
select m.id, 6, jsonb_build_object(
  'fullName', 'Photo Check ' || right(m.id::text, 2), 'categories', jsonb_build_array('other'), 'address', 'Plot 33',
  'regionId', d.region_id, 'districtId', d.id, 'categoryDetails', jsonb_build_object('description', 'Tailor'),
  'idType', 'passport', 'identitySaved', true, 'facePhoto', true, 'idPhoto', true)
  || case right(m.id::text, 2)
       when '01' then '{"photoChecks": {"face": "passed", "id": "passed"}}'::jsonb
       when '02' then '{"photoChecks": {"face": "passed", "id": "skipped"}}'::jsonb
       else '{}'::jsonb
     end
from public.members m, (select id, region_id from public.districts limit 1) d
where m.id::text like '00000000-0000-0000-0000-0000000033%';

create function pg_temp.skipped(who text) returns boolean language sql as $$
  select photo_checks_skipped from public.verification_requests
  where member_id = ('00000000-0000-0000-0000-0000000033' || who)::uuid;
$$;

select is(
  (select array_agg(private.submit_registration(id) order by id) from public.members
   where id::text like '00000000-0000-0000-0000-0000000033%'),
  array['ok', 'ok', 'ok'], 'all three applicants send');
select is(pg_temp.skipped('01'), false, 'both photos checked: the checks ran');
select is(pg_temp.skipped('02'), true, 'the ID check did not run: marked for the admin');
select is(pg_temp.skipped('03'), true, 'a draft with no record of the checks counts as not run');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', '00000000-0000-0000-0000-000000003302', 'role', 'authenticated', 'otp_verified', true)::text, true);
select is((select count(*)::int from public.verification_requests), 0,
  'an applicant cannot read verification requests, so never the flag');

select * from finish();
rollback;
