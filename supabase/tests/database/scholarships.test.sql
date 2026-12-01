begin;
create extension if not exists pgtap with schema extensions;
create or replace function access.accepted_terms_and_privacy() returns boolean language sql stable as 'select true';
select plan(39);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000024' || k)::uuid, 'sc' || k || '@test.invalid'
from unnest(array['01', 'a1']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000002401', 'sc_member', 'approved');
insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000024a1', 'Scholarship Admin', 'admin', true);

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000024' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;

select ok((select count(*) >= 12 from public.fields_of_study), 'a Field of study list exists');
select ok(exists (select 1 from public.fields_of_study where name_en = 'Health and medicine' and name_sw <> ''),
  'with Swahili names');
select is((select count(*)::int from public.public_listing_sources
           where key in ('moe', 'daad') and kind = 'scholarships' and not active and not reader_ready), 2,
  'the Ministry of Education and DAAD wait for their readers, switched off');
select ok((select active and reader_ready from public.public_listing_sources where key = 'cscuk'),
  'the Commonwealth Scholarship Commission has a reader and is switched on (O25)');
select ok(exists (select 1 from cron.job where jobname = 'import-public-listings-cscuk'), 'and is read daily');

select set_config('test.yes', private.save_public_listing('cscuk', jsonb_build_object(
  'external_id', 'masters-2027', 'title', 'Commonwealth Master''s Scholarships 2027',
  'employer', 'Commonwealth Scholarship Commission', 'summary', 'Full funding for a one-year Master''s in the UK.',
  'original_url', 'https://cscuk.fcdo.gov.uk/scholarships/commonwealth-masters-scholarships/',
  'closing_on', (current_date + 60)::text, 'eligibility', 'yes',
  'eligibility_quote', 'Citizens of Tanzania are eligible to apply.',
  'who_can_apply', 'Citizens of low and middle income Commonwealth countries with a first degree.',
  'level', 'masters', 'field_of_study', 'Any field', 'place', 'abroad', 'country', 'United Kingdom',
  'pays', 'Full funding'))::text, true);
select is((select eligibility from public.public_listings where id = current_setting('test.yes')::uuid), 'yes',
  'a scholarship notice keeps the eligibility answer');
select is((select eligibility_quote from public.public_listings where id = current_setting('test.yes')::uuid),
  'Citizens of Tanzania are eligible to apply.', 'and the sentence it rests on');
select is((select f.name_en from public.public_listings l join public.fields_of_study f on f.id = l.suggested_field_id
           where l.id = current_setting('test.yes')::uuid), 'Any field', 'the field of study is suggested by name');
select is((select suggested_level from public.public_listings where id = current_setting('test.yes')::uuid), 'masters',
  'and the level');

select set_config('test.unclear', private.save_public_listing('moe', jsonb_build_object(
  'external_id', 'notice-7', 'title', 'Scholarship za Nje ya Nchi 2027',
  'original_url', 'https://www.moe.go.tz/sw/matangazo/scholarship-za-nje-ya-nchi',
  'closing_on', (current_date + 30)::text, 'eligibility', 'unclear',
  'who_can_apply', 'Not stated in the notice.'))::text, true);
select is((select eligibility from public.public_listings where id = current_setting('test.unclear')::uuid), 'unclear',
  'an unclear one reaches staff, marked unclear');

select throws_ok($$ select private.save_public_listing('daad', jsonb_build_object(
  'external_id', 'x-1', 'title', 'Only for Latin America', 'original_url', 'https://www2.daad.de/x',
  'eligibility', 'no')) $$, 'P0001', 'eligibility', 'a notice Tanzanians cannot apply for is never saved');
select throws_ok($$ select private.save_public_listing('daad', jsonb_build_object(
  'external_id', 'x-2', 'title', 'No answer', 'original_url', 'https://www2.daad.de/y')) $$, 'P0001', 'eligibility',
  'nor one the check did not answer');

select private.record_filtered_out('daad', 4);
select is((select last_filtered_out from public.public_listing_sources where key = 'daad'), 4,
  'the run records how many notices it filtered out');

select set_config('test.field', (select id::text from public.fields_of_study where name_en = 'Health and medicine'),
  true);

set local role authenticated;
select pg_temp.login('01');
select ok(exists (select 1 from public.fields_of_study), 'members read the Field of study list');
select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', current_setting('test.field')::uuid, 'abroad', 'United Kingdom', null, 'Anyone',
  current_date + 30, false)), 'not_staff', 'a member cannot approve a scholarship');
select is((select result from public.add_scholarship_listing('Chevening Scholarships 2027', 'Chevening',
  'https://www.chevening.org/scholarships/', null, true, 'masters', current_setting('test.field')::uuid, 'abroad',
  'United Kingdom', null, 'Anyone', current_date + 30, false)), 'not_staff', 'nor add one by hand');

select pg_temp.login('a1');
select is((select result from public.approve_public_listing(current_setting('test.yes')::uuid, null, null, true,
  null)), 'needs_details', 'a scholarship cannot go through the job and tender approval');
select is((select outcome from public.approve_public_listings(array[current_setting('test.yes')::uuid])),
  'needs_details', 'nor through approve selected');
select is((select status from public.public_listings where id = current_setting('test.yes')::uuid), 'waiting',
  'it stays waiting');

select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', null, 'abroad', 'United Kingdom', null, 'Anyone', current_date + 30, false)),
  'scholarship_details', 'a field of study is required');
select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', current_setting('test.field')::uuid, 'abroad', 'United Kingdom', null, '  ',
  current_date + 30, false)), 'scholarship_details', 'and a Who can apply line');
select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', current_setting('test.field')::uuid, 'abroad', null, null, 'Anyone',
  current_date + 30, false)), 'place', 'abroad needs a country');
select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', current_setting('test.field')::uuid, 'abroad', 'United Kingdom', null, 'Anyone',
  (current_date + interval '13 months')::date, false)), 'closing_too_far', 'a closing date over 12 months ahead is refused');
select is((select result from public.approve_scholarship_listing(current_setting('test.yes')::uuid,
  'CSC', 'masters', current_setting('test.field')::uuid, 'abroad', 'United Kingdom', null, 'Anyone',
  current_date - 1, false)), 'closing_date', 'a closing date that has passed is refused');

select set_config('test.post', (select opportunity_id::text from public.approve_scholarship_listing(
  current_setting('test.yes')::uuid, 'Commonwealth Scholarship Commission', 'masters',
  current_setting('test.field')::uuid, 'abroad', 'United Kingdom', 'Full funding',
  'Citizens of Commonwealth low and middle income countries with a first degree.',
  (current_date + interval '11 months')::date, false)), true);
reset role;
select is((select type || ' ' || status from public.opportunities where id = current_setting('test.post')::uuid),
  'scholarship published', 'approving publishes a Scholarship / Fellowship');
select ok((select sector_id is null and region_id is null from public.opportunities
           where id = current_setting('test.post')::uuid), 'with no sector and no region');
select is((select provider || ' / ' || level || ' / ' || country from public.scholarship_details
           where opportunity_id = current_setting('test.post')::uuid),
  'Commonwealth Scholarship Commission / masters / United Kingdom', 'its details are saved');
select is((select status from public.public_listings where id = current_setting('test.yes')::uuid), 'approved',
  'the listing is approved');
select ok(exists (select 1 from private.audit_log where action = 'public_listing.approved'
                  and target_id = current_setting('test.yes')::uuid), 'and the approval is in the audit log');
select throws_ok($$ insert into public.opportunities (poster_staff_id, type, title, remote, description, closing_at, status)
  values ('00000000-0000-0000-0000-0000000024a1', 'job', 'A job with no sector', true, repeat('x', 120),
          current_date + 5, 'published') $$, '23514', null, 'other types still need a sector');

set local role authenticated;
select pg_temp.login('a1');
select is((select result from public.approve_scholarship_listing(current_setting('test.unclear')::uuid,
  'Ministry of Education', 'undergraduate', current_setting('test.field')::uuid, 'abroad', 'Hungary', null,
  'Form six leavers', null, true)), 'ok', 'a rolling one needs no closing date');

select is((select result from public.add_scholarship_listing('Chevening Scholarships 2027', 'Chevening',
  'https://www.chevening.org/scholarships/', null, false, 'masters', current_setting('test.field')::uuid, 'abroad',
  'United Kingdom', null, 'Anyone', current_date + 30, false)), 'eligibility_tick',
  'adding by hand needs the Tanzanians can apply tick');
select is((select result from public.add_scholarship_listing('Chevening Scholarships 2027', 'Chevening',
  'http://www.chevening.org/', null, true, 'masters', current_setting('test.field')::uuid, 'abroad',
  'United Kingdom', null, 'Anyone', current_date + 30, false)), 'url', 'and a secure link to the official notice');
select set_config('test.hand', (select opportunity_id::text from public.add_scholarship_listing(
  'Chevening Scholarships 2027', 'Chevening', 'https://www.chevening.org/scholarships/', 'One-year Master''s in the UK.',
  true, 'masters', current_setting('test.field')::uuid, 'abroad', 'United Kingdom', 'Full funding',
  'Two years of work experience and a degree.', current_date + 45, false)), true);
reset role;
select is((select type || ' ' || status from public.opportunities where id = current_setting('test.hand')::uuid),
  'scholarship published', 'a scholarship added by hand is published at once');
select is((select l.eligibility || ' ' || s.key from public.public_listings l
           join public.public_listing_sources s on s.id = l.source_id
           where l.opportunity_id = current_setting('test.hand')::uuid), 'yes by_hand',
  'it is kept as a listing added by staff');
select ok(not exists (select 1 from public.public_listings l join public.public_listing_sources s on s.id = l.source_id
                      where s.key = 'by_hand' and l.status = 'waiting'), 'a refused one leaves nothing behind');

set local role authenticated;
select pg_temp.login('01');
select is((select count(*)::int from public.scholarship_details), 0,
  'members cannot read scholarship details directly');
select is((select public_source from public.opportunity_detail(current_setting('test.hand')::uuid)), 'Chevening',
  'one added by hand shows its provider as the source');
select is((select public_source from public.opportunity_detail(current_setting('test.post')::uuid)),
  'Commonwealth Scholarship Commission', 'one that was read shows its source');

select * from finish();
rollback;
