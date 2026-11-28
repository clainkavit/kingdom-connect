begin;
create extension if not exists pgtap with schema extensions;
create or replace function access.accepted_terms_and_privacy() returns boolean language sql stable as 'select true';
select plan(8);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000009' || k)::uuid, 'pll' || k || '@test.invalid'
from unnest(array['31', '32', 'b1']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000000931', 'pll_member', 'approved'),
  ('00000000-0000-0000-0000-000000000932', 'pll_looker', 'pending');
insert into public.staff (id, full_name, role, active) values
  ('00000000-0000-0000-0000-0000000009b1', 'Links Admin', 'admin', true);

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000009' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;

select set_config('test.tender', private.save_public_listing('nest', jsonb_build_object(
  'external_id', 'links-tender', 'title', 'Links tender', 'original_url', 'https://nest.go.tz/tenders/published-tenders',
  'search_hint', 'FA/2026/LINKS/01', 'closing_on', (current_date + 14)::text, 'region', 'SINGIDA',
  'sector', 'Construction'))::text, true);

set local role authenticated;
select pg_temp.login('b1');
select is((select a.outcome from public.approve_public_listings(array[current_setting('test.tender')::uuid]) a), 'ok',
  'staff approve the tender');
select set_config('test.post', (select opportunity_id::text from public.public_listings
                                where id = current_setting('test.tender')::uuid), true);

select pg_temp.login('31');
select is((select official_url || ' ' || official_search from public.opportunity_detail(current_setting('test.post')::uuid)),
  'https://nest.go.tz/tenders/published-tenders FA/2026/LINKS/01',
  'a member gets the list link and what to search for');

select pg_temp.login('32');
select is((select coalesce(official_url, '-') || ' ' || coalesce(official_search, '-')
           from public.opportunity_detail(current_setting('test.post')::uuid)), '- -',
  'someone who only looks gets neither');

reset role;
select private.save_public_listing('nest', jsonb_build_object(
  'external_id', 'links-tender', 'title', 'Links tender', 'original_url', 'https://nest.go.tz/tender/links-tender',
  'closing_on', (current_date + 14)::text));
select is((select original_url || ' ' || coalesce(search_hint, '-') from public.public_listings
           where id = current_setting('test.tender')::uuid), 'https://nest.go.tz/tender/links-tender -',
  'the daily read updates the link and search hint of an approved listing');

select private.save_public_listing('ajira_adverts', jsonb_build_object(
  'external_id', 'links-advert#' || n, 'title', 'Links post ' || n,
  'original_url', 'https://www.ajira.go.tz/archive?type=vacancies', 'search_hint', 'Links post ' || n))
from generate_series(1, 2) n;
select is(private.set_public_listing_url('ajira_adverts', 'links-advert#',
                                         'https://www.ajira.go.tz/api/v1/vacancies/attachment/token/t/download'), 2,
  'the posts of an advert read before point at its PDF');
select is((select string_agg(original_url || ' ' || coalesce(search_hint, '-'), ',') from public.public_listings
           where external_id like 'links-advert#%'),
  'https://www.ajira.go.tz/api/v1/vacancies/attachment/token/t/download -,https://www.ajira.go.tz/api/v1/vacancies/attachment/token/t/download -',
  'with nothing to search for');
select is(private.set_public_listing_url('ajira_adverts', 'links-advert#',
                                         'https://www.ajira.go.tz/api/v1/vacancies/attachment/token/t/download'), 0,
  'a second run changes nothing');

set local role authenticated;
select pg_temp.login('b1');
select throws_ok($$select private.set_public_listing_url('ajira_adverts', 'x', 'https://example.com')$$, '42501',
  null, 'nobody signed in can change a link');

select * from finish();
rollback;
