begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email)
select ('00000000-0000-0000-0000-0000000041' || k)::uuid, 'ao' || k || '@test.invalid'
from unnest(array['01', 'a1']) k;
insert into public.members (id, username, status) values
  ('00000000-0000-0000-0000-000000004101', 'ao_poster', 'approved');
insert into public.profiles (member_id, full_name) values
  ('00000000-0000-0000-0000-000000004101', 'Opportunity Poster');
insert into public.staff (id, full_name, role, active)
  values ('00000000-0000-0000-0000-0000000041a1', 'Posting Desk', 'admin', true);

select set_config('test.sector', (select id::text from public.sectors order by name_en limit 1), true);
select set_config('test.today', private.tanzania_today()::text, true);

create function pg_temp.post(id text, title text, member boolean, status text, closing int, published interval)
returns void language sql as $$
  insert into public.opportunities (id, poster_member_id, poster_staff_id, type, title, employment_type, remote,
                                    sector_id, description, closing_at, status, published_at, created_at)
  values (('00000000-0000-0000-0000-0000000041' || id)::uuid,
          case when member then '00000000-0000-0000-0000-000000004101'::uuid end,
          case when not member then '00000000-0000-0000-0000-0000000041a1'::uuid end,
          'job', title, 'full_time', true, current_setting('test.sector')::uuid,
          repeat('A fair description of the work to do. ', 4),
          current_setting('test.today')::date + closing, status, now() - published, now() - published);
$$;

select pg_temp.post('b1', 'AO Member live', true, 'published', 10, '1 hour');
select pg_temp.post('b2', 'AO Member waiting', true, 'pending_review', 10, '2 hours');
select pg_temp.post('b3', 'AO Member hidden', true, 'hidden', 10, '3 hours');
select pg_temp.post('b4', 'AO Member removed', true, 'removed', 10, '4 hours');
select pg_temp.post('b5', 'AO Member past closing', true, 'published', -1, '5 hours');
select pg_temp.post('b6', 'AO Member expired', true, 'expired', -3, '6 hours');
select pg_temp.post('b7', 'AO Member draft', true, 'draft', 10, '7 hours');
select pg_temp.post('c1', 'AO Admin post', false, 'published', 10, '1 hour');
select pg_temp.post('d1', 'AO Imported job', false, 'published', 10, '1 hour');

insert into public.public_listings (source_id, external_id, title, translated_title, status, opportunity_id,
                                    original_url)
values ((select id from public.public_listing_sources where key = 'ajira'), 'ao-test-1', 'Afisa Ugavi AO',
        'AO Imported job', 'approved', '00000000-0000-0000-0000-0000000041d1', 'https://example.test/ao'),
       ((select id from public.public_listing_sources where key = 'ajira'), 'ao-test-2', 'AO Still waiting',
        null, 'waiting', null, 'https://example.test/ao2');

create function pg_temp.login(who text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '00000000-0000-0000-0000-0000000041' || who, 'role', 'authenticated', 'otp_verified', true)::text, true);
$$;
create function pg_temp.titles(tab text, query text default 'AO ') returns text language sql as $$
  select coalesce(string_agg(title || ':' || status, ',' order by posted_at desc), '')
  from public.admin_opportunities(tab, query, 0);
$$;

set local role authenticated;

select pg_temp.login('01');
select is(pg_temp.titles('member'), '', 'a member gets nothing');

select pg_temp.login('a1');
select is(pg_temp.titles('member'),
  'AO Member live:live,AO Member waiting:waiting,AO Member hidden:hidden,AO Member removed:removed,'
  'AO Member past closing:closed,AO Member expired:closed',
  'member posts, newest first, each with its status; a published post past its closing date is closed; no drafts');
select is(pg_temp.titles('admin'), 'AO Admin post:live', 'admin posts leave out public listings');
select is(pg_temp.titles('public'), 'AO Imported job:live', 'public listings are published posts only, not waiting ones');
select is(pg_temp.titles('other'), '', 'an unknown tab is empty');
select is((select poster from public.admin_opportunities('member', 'AO Member live', 0)), 'Opportunity Poster',
  'a member post names the member');
select is((select poster from public.admin_opportunities('admin', 'AO Admin', 0)), 'Posting Desk',
  'an admin post names the staff account');
select is((select poster from public.admin_opportunities('public', 'AO Imported', 0)),
  (select name from public.public_listing_sources where key = 'ajira'), 'a public listing names its source');
select is(pg_temp.titles('public', 'afisa ugavi'), 'AO Imported job:live', 'search matches the original title too');
select is(pg_temp.titles('member', 'HIDDEN'), 'AO Member hidden:hidden', 'search ignores case');
select is(pg_temp.titles('member', '%'), '', 'a percent sign is text, not a wildcard');
select is((select total from public.admin_opportunities('member', 'AO Member', 0) limit 1), 6,
  'each row carries the total for paging');
select is((select count(*)::int from public.admin_opportunities('member', 'AO Member', 1)), 0,
  'the second page of six is empty');
select is((select closing_at from public.admin_opportunities('admin', 'AO Admin', 0)),
  current_setting('test.today')::date + 10, 'and the closing date');

select * from finish();
rollback;
