-- O26: the Ministry of Education and DAAD build their scholarship lists with JavaScript. A daily GitHub Actions job
-- opens both lists in a headless browser and hands the notice links to the receive-scholarship-links function, which
-- stores them here. The daily import then reads each notice (plain pages or PDFs) and checks whether Tanzanians can
-- apply. Each link remembers what its check found, so a notice is checked once, or again weekly while not yet open.

create table private.scholarship_links (
  source_key text not null references public.public_listing_sources (key),
  url text not null check (url ~ '^https://' and char_length(url) <= 1000),
  link_key text not null check (link_key ~ '^[A-Za-z0-9]{1,60}$'),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  closing_hint text check (char_length(closing_hint) <= 80),
  outcome text check (outcome in ('listed', 'filtered', 'not_open')),
  checked_at timestamptz,
  collected_at timestamptz not null default now(),
  primary key (source_key, url)
);

-- The collector's links for one source replace the previous set. A link seen again keeps its outcome.
create function private.set_scholarship_links(source_key text, links jsonb) returns int
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept int;
begin
  delete from private.scholarship_links k
  where k.source_key = set_scholarship_links.source_key
    and not exists (select 1 from jsonb_array_elements(coalesce(links, '[]')) l where l ->> 'url' = k.url);
  insert into private.scholarship_links as k (source_key, url, link_key, title, closing_hint)
  select set_scholarship_links.source_key, l ->> 'url', l ->> 'key', left(btrim(l ->> 'title'), 300),
         left(nullif(btrim(l ->> 'closing_hint'), ''), 80)
  from jsonb_array_elements(coalesce(links, '[]')) l
  on conflict (source_key, url) do update
    set title = excluded.title, closing_hint = excluded.closing_hint, link_key = excluded.link_key,
        collected_at = now();
  select count(*) into kept from private.scholarship_links k where k.source_key = set_scholarship_links.source_key;
  return kept;
end;
$$;

-- Links never checked, and ones that were not open a week ago, oldest first.
create function private.scholarship_links_to_check(source_key text, max int)
returns setof private.scholarship_links
language sql stable security definer set search_path = '' as $$
  select * from private.scholarship_links k
  where k.source_key = scholarship_links_to_check.source_key
    and (k.checked_at is null or (k.outcome = 'not_open' and k.checked_at < now() - interval '7 days'))
  order by k.collected_at, k.url
  limit greatest(scholarship_links_to_check.max, 0);
$$;

create function private.mark_scholarship_link(source_key text, url text, outcome text) returns void
language sql volatile security definer set search_path = '' as $$
  update private.scholarship_links k set outcome = mark_scholarship_link.outcome, checked_at = now()
  where k.source_key = mark_scholarship_link.source_key and k.url = mark_scholarship_link.url;
$$;

-- A listing's external id starts with its link key, so it stays seen while its notice is still on the list.
create function private.scholarship_seen_ids(source_key text) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.external_id order by l.external_id), '{}')
  from public.public_listings l
  join public.public_listing_sources s on s.id = l.source_id
  where s.key = scholarship_seen_ids.source_key
    and split_part(l.external_id, ':', 1) in (select k.link_key from private.scholarship_links k
                                                where k.source_key = scholarship_seen_ids.source_key);
$$;

-- The collector could not read a list: the source's run is recorded as failed, so staff see it.
create function private.fail_scholarship_links(source_key text, failure text) returns void
language sql volatile security definer set search_path = '' as $$
  select private.finish_public_listing_run(fail_scholarship_links.source_key, '{}'::text[],
                                           left(coalesce(nullif(btrim(fail_scholarship_links.failure), ''),
                                                         'The link collector failed'), 500));
$$;

revoke all on table private.scholarship_links from public, anon, authenticated;
revoke all on function private.set_scholarship_links(text, jsonb), private.scholarship_links_to_check(text, int),
  private.mark_scholarship_link(text, text, text), private.scholarship_seen_ids(text),
  private.fail_scholarship_links(text, text)
  from public, anon, authenticated;

update public.public_listing_sources set reader_ready = true, active = true where key in ('moe', 'daad');

-- After the collector's GitHub Actions run at 05:20 Tanzania time (02:20 UTC).
select cron.schedule('import-public-listings-' || src.key, src.at, format($job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_url')
      || '/import-public-listings',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := jsonb_build_object('source', %L),
    timeout_milliseconds := 150000)
$job$, src.key))
from (values ('moe', '55 2 * * *'), ('daad', '0 3 * * *')) as src (key, at);
