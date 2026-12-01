begin;
create extension if not exists pgtap with schema extensions;
create or replace function access.accepted_terms_and_privacy() returns boolean language sql stable as 'select true';
select plan(12);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000027' || k)::uuid, 'sm' || k || '@test.invalid'
from unnest(array['01', '02', 'a1']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000002701', 'sm_medic', 'approved'),
  ('00000000-0000-0000-0000-000000002702', 'sm_accountant', 'approved');
insert into public.profiles (member_id, full_name, study_institution, study_course, study_year) values
  ('00000000-0000-0000-0000-000000002701', 'Medical Student', 'Shihezi University', 'MBBS (Medicine)', 4),
  ('00000000-0000-0000-0000-000000002702', 'Accounting Student', 'IFM', 'Accounting', 4);
insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000027a1', 'Scholarship Staff', 'admin', true);

insert into public.opportunities (id, poster_staff_id, type, title, remote, description, closing_at, status,
                                  published_at)
values ('00000000-0000-0000-0000-00000000270a', '00000000-0000-0000-0000-0000000027a1', 'scholarship',
        'Medical Master''s Scholarship 2027', false, repeat('A scholarship for doctors. ', 6),
        current_date + 40, 'published', now());
insert into public.opportunities (id, poster_staff_id, type, title, employment_type, remote, sector_id, description,
                                  closing_at, status, published_at)
select '00000000-0000-0000-0000-00000000270b', '00000000-0000-0000-0000-0000000027a1', 'job', 'Clinic Nurse',
       'full_time', true, s.id, repeat('A fair description of the work to do. ', 4), current_date + 40, 'published', now()
from public.sectors s limit 1;
insert into public.scholarship_details (opportunity_id, provider, level, field_of_study_id, place, country, pays,
                                        who_can_apply)
select '00000000-0000-0000-0000-00000000270a', 'Test Health Fund', 'masters', f.id, 'abroad', 'Germany',
       'Full funding', 'Medical graduates from Tanzania.'
from public.fields_of_study f where f.name_en = 'Health and medicine';

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000027' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;

select ok((select 'medicine' = any (keywords) from public.fields_of_study where name_en = 'Health and medicine'),
  'a field of study has words that match what members study');

set local role authenticated;
select pg_temp.login('01');

select is((select scholarship ->> 'provider' from public.opportunity_list(kind => 'scholarship')
           where id = '00000000-0000-0000-0000-00000000270a'), 'Test Health Fund',
  'the list gives a scholarship''s provider');
select is((select scholarship ->> 'field_en' from public.opportunity_list(kind => 'scholarship')
           where id = '00000000-0000-0000-0000-00000000270a'), 'Health and medicine', 'and its field of study');
select is((select count(*)::int from public.opportunity_list(kind => 'scholarship', level => 'masters')
           where id = '00000000-0000-0000-0000-00000000270a'), 1, 'filtering by level keeps it');
select is((select count(*)::int from public.opportunity_list(kind => 'scholarship', level => 'phd')
           where id = '00000000-0000-0000-0000-00000000270a'), 0, 'another level leaves it out');
select is((select count(*)::int from public.opportunity_list(
             kind => 'scholarship', field => (select id from public.fields_of_study where name_en = 'Law'))
           where id = '00000000-0000-0000-0000-00000000270a'), 0, 'another field leaves it out');
select is((select count(*)::int from public.opportunity_list(q => 'Health Fund')
           where id = '00000000-0000-0000-0000-00000000270a'), 1, 'search finds it by its provider');
select is((select scholarship ->> 'who_can_apply' from public.opportunity_detail('00000000-0000-0000-0000-00000000270a')),
  'Medical graduates from Tanzania.', 'the detail gives Who can apply');
select is((select count(*)::int from public.opportunity_list(kind => 'job')
           where id = '00000000-0000-0000-0000-00000000270b' and scholarship is null), 1,
  'other posts carry no scholarship details');

select ok(exists (select 1 from public.scan_opportunities() where id = '00000000-0000-0000-0000-00000000270a'),
  'Scan lists it for a member whose studies fit its field and level');
select is((select reasons -> 0 ->> 'code' from public.scan_opportunities()
           where id = '00000000-0000-0000-0000-00000000270a'), 'study', 'with the study reason');

select pg_temp.login('02');
select ok(not exists (select 1 from public.scan_opportunities() where id = '00000000-0000-0000-0000-00000000270a'),
  'but not for a member who studies something else');

select * from finish();
rollback;
