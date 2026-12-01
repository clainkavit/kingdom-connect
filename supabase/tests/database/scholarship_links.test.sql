begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

select is(private.set_scholarship_links('moe', jsonb_build_array(
  jsonb_build_object('url', 'https://www.moe.go.tz/cms-media?a=1', 'key', 'ASSETONE0000000000000000AA',
                     'title', 'CALL FOR APPLICATIONS', 'closing_hint', 'February 15, 2027'),
  jsonb_build_object('url', 'https://www.moe.go.tz/cms-media?a=2', 'key', 'ASSETTWO0000000000000000AA',
                     'title', 'MAJINA WALIOTEULIWA', 'closing_hint', '-'))), 2,
  'the collector''s links are stored for the source');

select private.mark_scholarship_link('moe', 'https://www.moe.go.tz/cms-media?a=1', 'listed');
select private.mark_scholarship_link('moe', 'https://www.moe.go.tz/cms-media?a=2', 'not_open');
select is((select count(*)::int from private.scholarship_links_to_check('moe', 10)), 0,
  'links checked recently are not checked again');

update private.scholarship_links set checked_at = now() - interval '8 days' where url like '%a=2';
select is((select title from private.scholarship_links_to_check('moe', 10)), 'MAJINA WALIOTEULIWA',
  'one that was not open is checked again after a week');

select is(private.set_scholarship_links('moe', jsonb_build_array(
  jsonb_build_object('url', 'https://www.moe.go.tz/cms-media?a=1', 'key', 'ASSETONE0000000000000000AA',
                     'title', 'CALL FOR APPLICATIONS (amended)', 'closing_hint', 'February 15, 2027'),
  jsonb_build_object('url', 'https://www.moe.go.tz/cms-media?a=3', 'key', 'ASSETTHREE00000000000000AA',
                     'title', 'SWISS GOVERNMENT EXCELLENCE SCHOLARSHIP'))), 2,
  'the next run replaces the list');
select is((select outcome from private.scholarship_links where url like '%a=1'), 'listed',
  'a link seen again keeps what the check found');
select is((select title from private.scholarship_links where url like '%a=1'), 'CALL FOR APPLICATIONS (amended)',
  'and takes the newer title');
select ok(not exists (select 1 from private.scholarship_links where url like '%a=2'),
  'a link the list no longer shows is dropped');
select is((select array_agg(url) from private.scholarship_links_to_check('moe', 10)),
  array['https://www.moe.go.tz/cms-media?a=3'], 'only the new one waits to be checked');

select private.save_public_listing('moe', jsonb_build_object(
  'external_id', 'ASSETONE0000000000000000AA:2027-02-15', 'title', 'CALL FOR APPLICATIONS',
  'original_url', 'https://www.moe.go.tz/cms-media?a=1', 'eligibility', 'yes', 'closing_on', '2027-02-15'));
select private.save_public_listing('moe', jsonb_build_object(
  'external_id', 'ASSETGONE000000000000000AA:2027-01-01', 'title', 'An older notice',
  'original_url', 'https://www.moe.go.tz/cms-media?a=9', 'eligibility', 'yes', 'closing_on', '2027-01-01'));
select is(private.scholarship_seen_ids('moe'), array['ASSETONE0000000000000000AA:2027-02-15'],
  'a listing counts as seen while its notice is still on the list');

select private.fail_scholarship_links('daad', 'The DAAD search did not load');
select is((select last_error from public.public_listing_sources where key = 'daad'),
  'The DAAD search did not load', 'a list the collector could not read shows as failed to staff');

select is((select count(*)::int from public.public_listing_sources
           where key in ('moe', 'daad') and active and reader_ready), 2,
  'the Ministry of Education and DAAD have readers and are switched on');
select is((select count(*)::int from cron.job
           where jobname in ('import-public-listings-moe', 'import-public-listings-daad')), 2,
  'and are read daily');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text,
  true);
select throws_ok($$ select count(*) from private.scholarship_links $$, '42501', null,
  'signed-in people cannot read the collected links');
select throws_ok($$ select private.set_scholarship_links('moe', '[]'::jsonb) $$, '42501', null,
  'nor replace them');

select * from finish();
rollback;
