-- O23: the official-site button opens the exact notice where the source has a page for one (an Ajira advert's PDF),
-- and where it has none (NeST, the Ajira portal, CRDB) members are told what to search for on the source's list
-- (decided 29 Nov 2026, #384).

alter table public.public_listings
  add column search_hint text check (char_length(search_hint) <= 300);

update public.public_listings l
set search_hint = case s.key when 'nest' then coalesce(nullif(btrim(l.details ->> 'reference_no'), ''), l.title)
                             else l.title end
from public.public_listing_sources s
where s.id = l.source_id and s.key in ('nest', 'ajira', 'crdb');

create or replace function private.save_public_listing(source_key text, listing jsonb) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  src public.public_listing_sources;
  region uuid;
  district uuid;
  sector uuid;
  saved uuid;
begin
  select * into src from public.public_listing_sources s where s.key = save_public_listing.source_key;
  if not found then
    raise exception 'unknown_source';
  end if;
  select r.id into region from public.regions r
  where lower(r.name_en) = lower(btrim(listing ->> 'region')) or lower(r.name_sw) = lower(btrim(listing ->> 'region'))
  limit 1;
  select d.id into district from public.districts d
  where (region is null or d.region_id = region)
    and (lower(d.name_en) = lower(btrim(listing ->> 'district')) or lower(d.name_sw) = lower(btrim(listing ->> 'district')))
  limit 1;
  if region is null and district is not null then
    select d.region_id into region from public.districts d where d.id = district;
  end if;
  select s.id into sector from public.sectors s where s.name_en = listing ->> 'sector' limit 1;

  insert into public.public_listings as l (source_id, external_id, title, employer, summary, details, original_url,
                                           language, opens_on, closing_on, closing_time, fee_note,
                                           suggested_region_id, suggested_district_id, suggested_sector_id,
                                           translated_title, translated_summary, search_hint)
  values (src.id, listing ->> 'external_id', left(btrim(listing ->> 'title'), 300),
          left(nullif(btrim(listing ->> 'employer'), ''), 200), left(nullif(btrim(listing ->> 'summary'), ''), 500),
          coalesce(listing -> 'details', '{}'), listing ->> 'original_url', coalesce(listing ->> 'language', 'en'),
          (listing ->> 'opens_on')::date, (listing ->> 'closing_on')::date, (listing ->> 'closing_time')::time,
          left(nullif(btrim(listing ->> 'fee_note'), ''), 300), region, district, sector,
          left(nullif(btrim(listing ->> 'translated_title'), ''), 300),
          left(nullif(btrim(listing ->> 'translated_summary'), ''), 500),
          left(nullif(btrim(listing ->> 'search_hint'), ''), 300))
  on conflict (source_id, external_id) do update
    set last_seen_at = now(), gone_at = null, original_url = excluded.original_url, search_hint = excluded.search_hint,
        title = case when l.status = 'waiting' then excluded.title else l.title end,
        summary = case when l.status = 'waiting' then excluded.summary else l.summary end,
        details = case when l.status = 'waiting' then excluded.details else l.details end,
        closing_on = case when l.status = 'waiting' then excluded.closing_on else l.closing_on end,
        closing_time = case when l.status = 'waiting' then excluded.closing_time else l.closing_time end,
        translated_title = coalesce(l.translated_title, excluded.translated_title),
        translated_summary = coalesce(l.translated_summary, excluded.translated_summary)
  returning l.id into saved;
  return saved;
end;
$$;

-- An advert read before keeps its posts; each run points them at the advert's own PDF.
create function private.set_public_listing_url(source_key text, prefix text, url text) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare
  changed int;
begin
  if url !~ '^https://' then
    raise exception 'bad_url';
  end if;
  update public.public_listings l set original_url = set_public_listing_url.url, search_hint = null
  from public.public_listing_sources s
  where s.id = l.source_id and s.key = set_public_listing_url.source_key
    and starts_with(l.external_id, set_public_listing_url.prefix) and l.original_url <> set_public_listing_url.url;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

revoke all on function private.save_public_listing(text, jsonb), private.set_public_listing_url(text, text, text)
  from public, anon, authenticated;

create or replace view private.opportunity_cards as
  select o.id, o.type, o.title, o.role, o.employment_type, o.remote, o.description, o.status, o.closing_at,
         o.published_at, o.created_at, o.featured_at is not null as featured, o.sector_id, o.region_id, o.district_id,
         o.poster_member_id = (select auth.uid()) as is_mine,
         sec.name_en as sector_en, sec.name_sw as sector_sw,
         reg.name_en as region_en, reg.name_sw as region_sw, dis.name_en as district_en, dis.name_sw as district_sw,
         case when o.poster_member_id is null then null
              when seen.visible then o.poster_member_id end as poster_id,
         case when pls.name is not null then pls.name
              when o.poster_member_id is null
                then (select s.value #>> '{}' from public.platform_settings s where s.key = 'platform_name')
              when seen.visible then coalesce(b.name, nullif(btrim(p.full_name), ''), m.username::text)
              else m.username::text end as poster_name,
         coalesce((select array_agg(sk.name::text order by sk.name)
                   from public.opportunity_skills os join public.skills sk on sk.id = os.skill_id
                   where os.opportunity_id = o.id), '{}') as skills,
         (not exists (select 1 from public.reports r
                      where r.target_type = 'opportunity' and r.target_id = o.id and r.status in ('open', 'under_review'))
          and (o.poster_member_id is null
               or (m.status = 'approved' and not access.is_blocked(o.poster_member_id, (select auth.uid()))))) as listable,
         (o.closing_at > private.tanzania_today()
          or (o.closing_at = private.tanzania_today()
              and (o.type <> 'tender'
                   or (now() at time zone 'Africa/Dar_es_Salaam')::time
                      <= coalesce((select td.closing_time from public.tender_details td where td.opportunity_id = o.id),
                                  time '23:59:59')))) as open_now,
         pls.name as public_source, pl.original_url as official_url, pl.fee_note, pl.search_hint as official_search
  from public.opportunities o
  left join public.sectors sec on sec.id = o.sector_id
  left join public.regions reg on reg.id = o.region_id
  left join public.districts dis on dis.id = o.district_id
  left join public.members m on m.id = o.poster_member_id
  left join public.profiles p on p.member_id = o.poster_member_id
  left join public.businesses b on b.member_id = o.poster_member_id and b.status = 'approved'
  left join public.public_listings pl on pl.opportunity_id = o.id
  left join public.public_listing_sources pls on pls.id = pl.source_id
  cross join lateral (
    select o.poster_member_id is not null
       and (not coalesce(p.hidden_from_directory, false) or access.is_connected(o.poster_member_id, (select auth.uid())))
       as visible) seen;



drop function public.opportunity_detail(uuid);
drop function access.opportunity_detail(uuid);

-- The official link and what to search for go only to verified members.
create function access.opportunity_detail(opportunity uuid)
returns table (id uuid, type text, title text, role text, employment_type text, remote boolean, description text,
               status text, region_en text, region_sw text, district_en text, district_sw text, sector_id uuid,
               sector_en text, sector_sw text, closing_at date, published_at timestamptz, featured boolean,
               poster_id uuid, poster_name text, is_mine boolean, skills text[], read_only boolean,
               public_source text, official_url text, fee_note text, official_search text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.title, c.role, c.employment_type, c.remote, c.description, c.status, c.region_en,
         c.region_sw, c.district_en, c.district_sw, c.sector_id, c.sector_en, c.sector_sw, c.closing_at,
         c.published_at, c.featured, case when (select access.is_member()) then c.poster_id end, c.poster_name,
         c.is_mine, c.skills, c.status <> 'published' or not c.open_now,
         c.public_source, case when (select access.is_member()) then c.official_url end, c.fee_note,
         case when (select access.is_member()) then c.official_search end
  from private.opportunity_cards c
  where c.id = opportunity_detail.opportunity and (select access.can_read_listings())
    and (c.is_mine or (c.listable and c.status in ('published', 'closed', 'expired')));
$$;
revoke all on function access.opportunity_detail(uuid) from public, anon;
grant execute on function access.opportunity_detail(uuid) to authenticated;

create function public.opportunity_detail(opportunity uuid)
returns table (id uuid, type text, title text, role text, employment_type text, remote boolean, description text,
               status text, region_en text, region_sw text, district_en text, district_sw text, sector_id uuid,
               sector_en text, sector_sw text, closing_at date, published_at timestamptz, featured boolean,
               poster_id uuid, poster_name text, is_mine boolean, skills text[], read_only boolean,
               public_source text, official_url text, fee_note text, official_search text)
language sql stable security invoker set search_path = '' as $$ select * from access.opportunity_detail(opportunity); $$;
revoke all on function public.opportunity_detail(uuid) from public, anon;
grant execute on function public.opportunity_detail(uuid) to authenticated;
