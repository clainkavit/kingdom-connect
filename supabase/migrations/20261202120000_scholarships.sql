-- O24: scholarships and fellowships (OPP-10, decided 2 Dec 2026, #389). A Scholarship / Fellowship is a public
-- listing type. Readers save only notices Tanzanians can apply for (yes) or may (unclear), with the sentence the
-- answer rests on and a drafted Who can apply line; staff approve each one with its details, or add one by hand
-- with a "Tanzanians can apply" tick. It has a field of study instead of a sector, and a place that may be abroad.

alter table public.opportunities drop constraint opportunities_type_check;
alter table public.opportunities add constraint opportunities_type_check
  check (type in ('job', 'partnership', 'collaboration', 'investment', 'tender', 'scholarship'));
alter table public.opportunities drop constraint opportunities_complete_unless_draft;
alter table public.opportunities add constraint opportunities_complete_unless_draft check (
  status = 'draft'
  or (closing_at is not null and char_length(description) >= 100
      and (type <> 'job' or employment_type is not null)
      and (type = 'scholarship' or (sector_id is not null and (remote or region_id is not null)))));

create table public.fields_of_study (
  id uuid primary key default gen_random_uuid(),
  name_en text not null unique,
  name_sw text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.fields_of_study
  for each row execute function private.set_updated_at();
insert into public.fields_of_study (name_en, name_sw) values
  ('Any field', 'Fani yoyote'),
  ('Agriculture and food', 'Kilimo na chakula'),
  ('Arts and humanities', 'Sanaa na binadamu'),
  ('Business and economics', 'Biashara na uchumi'),
  ('Computing and IT', 'Kompyuta na TEHAMA'),
  ('Education', 'Elimu'),
  ('Engineering and technology', 'Uhandisi na teknolojia'),
  ('Environment and natural resources', 'Mazingira na maliasili'),
  ('Health and medicine', 'Afya na tiba'),
  ('Law', 'Sheria'),
  ('Mathematics and statistics', 'Hisabati na takwimu'),
  ('Natural sciences', 'Sayansi asilia'),
  ('Social sciences', 'Sayansi za jamii'),
  ('Public policy and development', 'Sera na maendeleo');

alter table public.fields_of_study enable row level security;
revoke all on public.fields_of_study from anon, authenticated;
grant select, insert, update, delete on public.fields_of_study to authenticated;
create policy "base rule: signed in to read" on public.fields_of_study as restrictive for select to authenticated
  using ((select auth.uid()) is not null);
create policy "base rule: member or staff to insert" on public.fields_of_study as restrictive for insert
  to authenticated with check ((select access.is_member()) or (select access.is_staff()));
create policy "base rule: member or staff to update" on public.fields_of_study as restrictive for update
  to authenticated using ((select access.is_member()) or (select access.is_staff()))
  with check ((select access.is_member()) or (select access.is_staff()));
create policy "base rule: member or staff to delete" on public.fields_of_study as restrictive for delete
  to authenticated using ((select access.is_member()) or (select access.is_staff()));
create policy "everyone signed in" on public.fields_of_study for select to authenticated using (true);
create policy "staff insert" on public.fields_of_study for insert to authenticated
  with check ((select access.is_staff()));
create policy "staff update" on public.fields_of_study for update to authenticated
  using ((select access.is_staff())) with check ((select access.is_staff()));
create policy "staff delete" on public.fields_of_study for delete to authenticated
  using ((select access.is_staff()));

create table public.scholarship_details (
  opportunity_id uuid primary key references public.opportunities (id) on delete cascade,
  provider text not null check (char_length(btrim(provider)) between 1 and 120),
  level text not null check (level in ('undergraduate', 'masters', 'phd', 'short_programme', 'non_degree')),
  field_of_study_id uuid not null references public.fields_of_study (id),
  place text not null check (place in ('abroad', 'online', 'tanzania')),
  country text check (char_length(btrim(country)) between 1 and 80),
  pays text check (char_length(pays) <= 200),
  who_can_apply text not null check (char_length(btrim(who_can_apply)) between 1 and 500),
  rolling boolean not null default false,
  created_at timestamptz not null default now(),
  check ((place = 'abroad') = (country is not null))
);
alter table public.scholarship_details enable row level security;
revoke all on public.scholarship_details from anon, authenticated;
grant select on public.scholarship_details to authenticated;
create policy "base rule" on public.scholarship_details as restrictive for all to authenticated
  using ((select access.is_staff())) with check ((select access.is_staff()));
create policy "staff read" on public.scholarship_details for select to authenticated
  using ((select access.is_staff()));

alter table public.public_listing_sources drop constraint public_listing_sources_kind_check;
alter table public.public_listing_sources add constraint public_listing_sources_kind_check
  check (kind in ('tenders', 'jobs', 'scholarships'));
alter table public.public_listing_sources add column last_filtered_out int check (last_filtered_out >= 0);

insert into public.public_listing_sources (key, name, kind, page_url, active, reader_ready) values
  ('cscuk', 'Commonwealth Scholarship Commission', 'scholarships',
   'https://cscuk.fcdo.gov.uk/about-us/scholarships-and-fellowships/', false, false),
  ('moe', 'Ministry of Education', 'scholarships', 'https://www.moe.go.tz/sw/scholarships', false, false),
  ('daad', 'DAAD', 'scholarships',
   'https://www2.daad.de/deutschland/stipendium/datenbank/en/21148-scholarship-database/', false, false),
  ('by_hand', 'Added by staff', 'scholarships', 'https://kingdom-connect.invalid/added-by-staff', false, false);

alter table public.public_listings
  add column eligibility text check (eligibility in ('yes', 'unclear')),
  add column eligibility_quote text check (char_length(eligibility_quote) <= 500),
  add column who_can_apply text check (char_length(who_can_apply) <= 500),
  add column suggested_level text
    check (suggested_level in ('undergraduate', 'masters', 'phd', 'short_programme', 'non_degree')),
  add column suggested_field_id uuid references public.fields_of_study (id),
  add column place text check (place in ('abroad', 'online', 'tanzania')),
  add column country text check (char_length(country) <= 80),
  add column pays text check (char_length(pays) <= 200),
  add column rolling boolean not null default false;

-- A scholarship notice is saved only with a yes or unclear answer; a reader drops the ones Tanzanians cannot apply
-- for and counts them with record_filtered_out.
create or replace function private.save_public_listing(source_key text, listing jsonb) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  src public.public_listing_sources;
  region uuid;
  district uuid;
  sector uuid;
  field uuid;
  saved uuid;
begin
  select * into src from public.public_listing_sources s where s.key = save_public_listing.source_key;
  if not found then
    raise exception 'unknown_source';
  end if;
  if src.kind = 'scholarships' and coalesce(listing ->> 'eligibility', '') not in ('yes', 'unclear') then
    raise exception 'eligibility';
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
  select f.id into field from public.fields_of_study f where f.name_en = listing ->> 'field_of_study' limit 1;

  insert into public.public_listings as l (source_id, external_id, title, employer, summary, details, original_url,
                                           language, opens_on, closing_on, closing_time, fee_note,
                                           suggested_region_id, suggested_district_id, suggested_sector_id,
                                           translated_title, translated_summary, search_hint, eligibility,
                                           eligibility_quote, who_can_apply, suggested_level, suggested_field_id,
                                           place, country, pays, rolling)
  values (src.id, listing ->> 'external_id', left(btrim(listing ->> 'title'), 300),
          left(nullif(btrim(listing ->> 'employer'), ''), 200), left(nullif(btrim(listing ->> 'summary'), ''), 500),
          coalesce(listing -> 'details', '{}'), listing ->> 'original_url', coalesce(listing ->> 'language', 'en'),
          (listing ->> 'opens_on')::date, (listing ->> 'closing_on')::date, (listing ->> 'closing_time')::time,
          left(nullif(btrim(listing ->> 'fee_note'), ''), 300), region, district, sector,
          left(nullif(btrim(listing ->> 'translated_title'), ''), 300),
          left(nullif(btrim(listing ->> 'translated_summary'), ''), 500),
          left(nullif(btrim(listing ->> 'search_hint'), ''), 300),
          case when src.kind = 'scholarships' then listing ->> 'eligibility' end,
          left(nullif(btrim(listing ->> 'eligibility_quote'), ''), 500),
          left(nullif(btrim(listing ->> 'who_can_apply'), ''), 500),
          case when listing ->> 'level' in ('undergraduate', 'masters', 'phd', 'short_programme', 'non_degree')
               then listing ->> 'level' end,
          field,
          case when listing ->> 'place' in ('abroad', 'online', 'tanzania') then listing ->> 'place' end,
          left(nullif(btrim(listing ->> 'country'), ''), 80), left(nullif(btrim(listing ->> 'pays'), ''), 200),
          coalesce((listing ->> 'rolling')::boolean, false))
  on conflict (source_id, external_id) do update
    set last_seen_at = now(), gone_at = null, original_url = excluded.original_url, search_hint = excluded.search_hint,
        title = case when l.status = 'waiting' then excluded.title else l.title end,
        summary = case when l.status = 'waiting' then excluded.summary else l.summary end,
        details = case when l.status = 'waiting' then excluded.details else l.details end,
        closing_on = case when l.status = 'waiting' then excluded.closing_on else l.closing_on end,
        closing_time = case when l.status = 'waiting' then excluded.closing_time else l.closing_time end,
        eligibility = case when l.status = 'waiting' then excluded.eligibility else l.eligibility end,
        eligibility_quote = case when l.status = 'waiting' then excluded.eligibility_quote else l.eligibility_quote end,
        who_can_apply = coalesce(l.who_can_apply, excluded.who_can_apply),
        translated_title = coalesce(l.translated_title, excluded.translated_title),
        translated_summary = coalesce(l.translated_summary, excluded.translated_summary)
  returning l.id into saved;
  return saved;
end;
$$;

create function private.record_filtered_out(source_key text, filtered int) returns void
language sql volatile security definer set search_path = '' as $$
  update public.public_listing_sources set last_filtered_out = greatest(record_filtered_out.filtered, 0)
  where key = record_filtered_out.source_key;
$$;
revoke all on function private.save_public_listing(text, jsonb), private.record_filtered_out(text, int)
  from public, anon, authenticated;

-- Jobs and tenders keep their approval; a scholarship needs its own details, so this one answers needs_details and
-- approve selected leaves it for staff to open.
create or replace function access.approve_public_listing(listing uuid, region uuid, district uuid, remote boolean,
                                                         sector uuid, skills text[] default '{}', closing date default null,
                                                         employment_type text default null,
                                                         translated_title text default null,
                                                         translated_summary text default null,
                                                         fee_note text default null)
returns table (result text, opportunity_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  item public.public_listings;
  src public.public_listing_sources;
  kind text;
  closes date;
  body text;
  made uuid;
  tags text[];
  tag text;
  skill uuid;
begin
  if not (select access.is_staff()) then
    return query select 'not_staff', null::uuid;
    return;
  end if;
  select * into item from public.public_listings l where l.id = approve_public_listing.listing for update;
  if not found then
    return query select 'not_found', null::uuid;
    return;
  end if;
  if item.status <> 'waiting' then
    return query select 'already_decided', null::uuid;
    return;
  end if;
  select * into src from public.public_listing_sources s where s.id = item.source_id;
  if src.kind = 'scholarships' then
    return query select 'needs_details', null::uuid;
    return;
  end if;
  kind := case when src.kind = 'tenders' then 'tender' else 'job' end;
  closes := coalesce(approve_public_listing.closing, item.closing_on);
  if closes is null or closes < private.tanzania_today() then
    return query select 'closing_date', null::uuid;
    return;
  end if;
  if approve_public_listing.sector is null
     or (not coalesce(approve_public_listing.remote, false) and approve_public_listing.region is null) then
    return query select 'place_and_sector', null::uuid;
    return;
  end if;
  if kind = 'job' and coalesce(approve_public_listing.employment_type, '')
                      not in ('full_time', 'part_time', 'contract', 'internship') then
    return query select 'employment_type', null::uuid;
    return;
  end if;
  select coalesce(array_agg(distinct n), '{}') into tags
  from unnest(coalesce(approve_public_listing.skills, '{}')) raw, private.normalize_skill(raw) n where n <> '';
  if cardinality(tags) > 5 or exists (select 1 from unnest(tags) n where char_length(n) > 40) then
    return query select 'too_many_skills', null::uuid;
    return;
  end if;

  body := concat_ws(E'\n',
    btrim(item.title),
    nullif(btrim(coalesce(approve_public_listing.translated_title, item.translated_title, '')), ''),
    nullif(btrim(coalesce(item.summary, '')), ''),
    nullif(btrim(coalesce(approve_public_listing.translated_summary, item.translated_summary, '')), ''),
    case when item.employer is not null then item.employer end,
    case when item.details ->> 'reference_no' is not null then 'Ref: ' || (item.details ->> 'reference_no') end,
    case when item.details ->> 'posts' is not null then 'Posts / Nafasi: ' || (item.details ->> 'posts') end,
    nullif(btrim(coalesce(approve_public_listing.fee_note, item.fee_note, '')), ''),
    'Public listing from ' || src.name || '. Read the full notice and apply on the official site. '
      || 'Tangazo la umma kutoka ' || src.name || '. Soma tangazo kamili na uombe kwenye tovuti rasmi.');

  insert into public.opportunities (poster_staff_id, type, title, employment_type, region_id, district_id, remote,
                                    sector_id, description, closing_at, no_fee_declared, status, reviewed_by,
                                    approved_at, published_at)
  values (auth.uid(), kind, left(btrim(item.title), 120),
          case when kind = 'job' then approve_public_listing.employment_type end,
          approve_public_listing.region, approve_public_listing.district, coalesce(approve_public_listing.remote, false),
          approve_public_listing.sector, left(body, 5000), closes, false, 'published', auth.uid(), now(), now())
  returning id into made;
  if kind = 'tender' then
    insert into public.tender_details (opportunity_id, issuing_org, reference_no, scope, closing_time)
    values (made, left(coalesce(item.employer, src.name), 120),
            left(coalesce(item.details ->> 'reference_no', item.external_id), 60),
            left(btrim(item.title), 3000), coalesce(item.closing_time, time '17:00'));
  end if;
  foreach tag in array tags loop
    select y.skill_id into skill from public.skill_synonyms y where y.from_name = tag::extensions.citext;
    if skill is null then
      insert into public.skills (name) values (tag) on conflict (name) do nothing;
      select s.id into skill from public.skills s where s.name = tag::extensions.citext;
    end if;
    insert into public.opportunity_skills (opportunity_id, skill_id) values (made, skill) on conflict do nothing;
    skill := null;
  end loop;

  update public.public_listings l
  set status = 'approved', opportunity_id = made, decided_by = auth.uid(), decided_at = now(),
      translated_title = coalesce(nullif(btrim(approve_public_listing.translated_title), ''), l.translated_title),
      translated_summary = coalesce(nullif(btrim(approve_public_listing.translated_summary), ''), l.translated_summary),
      fee_note = coalesce(nullif(btrim(approve_public_listing.fee_note), ''), l.fee_note)
  where l.id = item.id;
  insert into private.audit_log (actor_staff_id, action, target_type, target_id, before, after, ip_address)
  values (auth.uid(), 'public_listing.approved', 'public_listings', item.id, jsonb_build_object('status', 'waiting'),
          jsonb_build_object('status', 'approved', 'opportunity_id', made, 'source', src.name, 'title', item.title),
          private.request_ip());
  return query select 'ok', made;
end;
$$;

-- A rolling scholarship has no closing date: its post stays open for 12 months, until its source drops it, or
-- until staff close it.
create function access.approve_scholarship_listing(listing uuid, provider text, level text, field uuid, place text,
                                                   country text, pays text, who_can_apply text, closing date,
                                                   rolling boolean, translated_title text default null,
                                                   translated_summary text default null, fee_note text default null)
returns table (result text, opportunity_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  item public.public_listings;
  src public.public_listing_sources;
  closes date;
  shown_source text;
  body text;
  made uuid;
begin
  if not (select access.is_staff()) then
    return query select 'not_staff', null::uuid;
    return;
  end if;
  select * into item from public.public_listings l where l.id = approve_scholarship_listing.listing for update;
  if not found then
    return query select 'not_found', null::uuid;
    return;
  end if;
  if item.status <> 'waiting' then
    return query select 'already_decided', null::uuid;
    return;
  end if;
  select * into src from public.public_listing_sources s where s.id = item.source_id;
  if src.kind <> 'scholarships' then
    return query select 'not_scholarship', null::uuid;
    return;
  end if;
  if nullif(btrim(coalesce(approve_scholarship_listing.provider, '')), '') is null
     or nullif(btrim(coalesce(approve_scholarship_listing.who_can_apply, '')), '') is null
     or approve_scholarship_listing.field is null
     or coalesce(approve_scholarship_listing.level, '') not in
          ('undergraduate', 'masters', 'phd', 'short_programme', 'non_degree')
     or char_length(btrim(approve_scholarship_listing.provider)) > 120
     or char_length(btrim(approve_scholarship_listing.who_can_apply)) > 500
     or char_length(coalesce(approve_scholarship_listing.pays, '')) > 200 then
    return query select 'scholarship_details', null::uuid;
    return;
  end if;
  if coalesce(approve_scholarship_listing.place, '') not in ('abroad', 'online', 'tanzania')
     or ((approve_scholarship_listing.place = 'abroad')
         <> (nullif(btrim(coalesce(approve_scholarship_listing.country, '')), '') is not null))
     or char_length(btrim(coalesce(approve_scholarship_listing.country, ''))) > 80 then
    return query select 'place', null::uuid;
    return;
  end if;
  if coalesce(approve_scholarship_listing.rolling, false) then
    closes := (private.tanzania_today() + interval '12 months')::date;
  else
    closes := coalesce(approve_scholarship_listing.closing, item.closing_on);
    if closes is null or closes < private.tanzania_today() then
      return query select 'closing_date', null::uuid;
      return;
    end if;
    if closes > (private.tanzania_today() + interval '12 months')::date then
      return query select 'closing_too_far', null::uuid;
      return;
    end if;
  end if;

  shown_source := case when src.key = 'by_hand' then btrim(approve_scholarship_listing.provider) else src.name end;
  body := concat_ws(E'\n',
    btrim(item.title),
    nullif(btrim(coalesce(approve_scholarship_listing.translated_title, item.translated_title, '')), ''),
    nullif(btrim(coalesce(item.summary, '')), ''),
    nullif(btrim(coalesce(approve_scholarship_listing.translated_summary, item.translated_summary, '')), ''),
    btrim(approve_scholarship_listing.who_can_apply),
    nullif(btrim(coalesce(approve_scholarship_listing.fee_note, item.fee_note, '')), ''),
    'Public listing from ' || shown_source || '. Read the full notice and apply on the official site. '
      || 'Tangazo la umma kutoka ' || shown_source || '. Soma tangazo kamili na uombe kwenye tovuti rasmi.');

  insert into public.opportunities (poster_staff_id, type, title, remote, description, closing_at, no_fee_declared,
                                    status, reviewed_by, approved_at, published_at)
  values (auth.uid(), 'scholarship', left(btrim(item.title), 120), approve_scholarship_listing.place = 'online',
          left(body, 5000), closes, false, 'published', auth.uid(), now(), now())
  returning id into made;
  insert into public.scholarship_details (opportunity_id, provider, level, field_of_study_id, place, country, pays,
                                          who_can_apply, rolling)
  values (made, btrim(approve_scholarship_listing.provider), approve_scholarship_listing.level,
          approve_scholarship_listing.field, approve_scholarship_listing.place,
          case when approve_scholarship_listing.place = 'abroad' then btrim(approve_scholarship_listing.country) end,
          nullif(btrim(coalesce(approve_scholarship_listing.pays, '')), ''),
          btrim(approve_scholarship_listing.who_can_apply), coalesce(approve_scholarship_listing.rolling, false));

  update public.public_listings l
  set status = 'approved', opportunity_id = made, decided_by = auth.uid(), decided_at = now(),
      employer = left(btrim(approve_scholarship_listing.provider), 200),
      who_can_apply = btrim(approve_scholarship_listing.who_can_apply),
      translated_title = coalesce(nullif(btrim(approve_scholarship_listing.translated_title), ''), l.translated_title),
      translated_summary = coalesce(nullif(btrim(approve_scholarship_listing.translated_summary), ''),
                                    l.translated_summary),
      fee_note = coalesce(nullif(btrim(approve_scholarship_listing.fee_note), ''), l.fee_note)
  where l.id = item.id;
  insert into private.audit_log (actor_staff_id, action, target_type, target_id, before, after, ip_address)
  values (auth.uid(), 'public_listing.approved', 'public_listings', item.id, jsonb_build_object('status', 'waiting'),
          jsonb_build_object('status', 'approved', 'opportunity_id', made, 'source', shown_source,
                             'title', item.title, 'kind', 'scholarship'),
          private.request_ip());
  return query select 'ok', made;
end;
$$;

-- A scholarship staff add by hand: saved under "Added by staff" and approved at once. Nothing is kept if any
-- detail is refused.
create function access.add_scholarship_listing(title text, provider text, original_url text, summary text,
                                               tanzanians_can_apply boolean, level text, field uuid, place text,
                                               country text, pays text, who_can_apply text, closing date,
                                               rolling boolean, fee_note text default null)
returns table (result text, opportunity_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  saved uuid;
  outcome record;
begin
  if not (select access.is_staff()) then
    return query select 'not_staff', null::uuid;
    return;
  end if;
  if not coalesce(add_scholarship_listing.tanzanians_can_apply, false) then
    return query select 'eligibility_tick', null::uuid;
    return;
  end if;
  if coalesce(add_scholarship_listing.original_url, '') !~ '^https://\S+\.\S+' then
    return query select 'url', null::uuid;
    return;
  end if;
  if char_length(btrim(coalesce(add_scholarship_listing.title, ''))) not between 5 and 120
     or char_length(coalesce(add_scholarship_listing.summary, '')) > 500 then
    return query select 'title', null::uuid;
    return;
  end if;

  insert into public.public_listings (source_id, external_id, title, employer, summary, original_url, closing_on,
                                      eligibility, who_can_apply, place, country, pays, rolling, fee_note)
  select s.id, gen_random_uuid()::text, btrim(add_scholarship_listing.title),
         left(nullif(btrim(coalesce(add_scholarship_listing.provider, '')), ''), 200),
         nullif(btrim(coalesce(add_scholarship_listing.summary, '')), ''), add_scholarship_listing.original_url,
         add_scholarship_listing.closing, 'yes', left(btrim(coalesce(add_scholarship_listing.who_can_apply, '')), 500),
         case when add_scholarship_listing.place in ('abroad', 'online', 'tanzania') then add_scholarship_listing.place end,
         left(nullif(btrim(coalesce(add_scholarship_listing.country, '')), ''), 80),
         left(nullif(btrim(coalesce(add_scholarship_listing.pays, '')), ''), 200),
         coalesce(add_scholarship_listing.rolling, false),
         left(nullif(btrim(coalesce(add_scholarship_listing.fee_note, '')), ''), 300)
  from public.public_listing_sources s where s.key = 'by_hand'
  returning id into saved;

  select * into outcome from access.approve_scholarship_listing(saved, add_scholarship_listing.provider,
    add_scholarship_listing.level, add_scholarship_listing.field, add_scholarship_listing.place,
    add_scholarship_listing.country, add_scholarship_listing.pays, add_scholarship_listing.who_can_apply,
    add_scholarship_listing.closing, add_scholarship_listing.rolling, null, null, add_scholarship_listing.fee_note);
  if outcome.result <> 'ok' then
    delete from public.public_listings where id = saved;
  end if;
  return query select outcome.result, outcome.opportunity_id;
end;
$$;

revoke all on function access.approve_scholarship_listing(uuid, text, text, uuid, text, text, text, text, date, boolean,
                                                          text, text, text),
  access.add_scholarship_listing(text, text, text, text, boolean, text, uuid, text, text, text, text, date, boolean, text)
  from public, anon;
grant execute on function access.approve_scholarship_listing(uuid, text, text, uuid, text, text, text, text, date,
                                                             boolean, text, text, text),
  access.add_scholarship_listing(text, text, text, text, boolean, text, uuid, text, text, text, text, date, boolean, text)
  to authenticated;

create function public.approve_scholarship_listing(listing uuid, provider text, level text, field uuid, place text,
                                                   country text, pays text, who_can_apply text, closing date,
                                                   rolling boolean, translated_title text default null,
                                                   translated_summary text default null, fee_note text default null)
returns table (result text, opportunity_id uuid)
language sql volatile security invoker set search_path = '' as $$
  select * from access.approve_scholarship_listing(listing, provider, level, field, place, country, pays,
                                                   who_can_apply, closing, rolling, translated_title,
                                                   translated_summary, fee_note);
$$;
create function public.add_scholarship_listing(title text, provider text, original_url text, summary text,
                                               tanzanians_can_apply boolean, level text, field uuid, place text,
                                               country text, pays text, who_can_apply text, closing date,
                                               rolling boolean, fee_note text default null)
returns table (result text, opportunity_id uuid)
language sql volatile security invoker set search_path = '' as $$
  select * from access.add_scholarship_listing(title, provider, original_url, summary, tanzanians_can_apply, level,
                                               field, place, country, pays, who_can_apply, closing, rolling, fee_note);
$$;
revoke all on function public.approve_scholarship_listing(uuid, text, text, uuid, text, text, text, text, date, boolean,
                                                          text, text, text),
  public.add_scholarship_listing(text, text, text, text, boolean, text, uuid, text, text, text, text, date, boolean, text)
  from public, anon;
grant execute on function public.approve_scholarship_listing(uuid, text, text, uuid, text, text, text, text, date,
                                                             boolean, text, text, text),
  public.add_scholarship_listing(text, text, text, text, boolean, text, uuid, text, text, text, text, date, boolean, text)
  to authenticated;

-- Members see the provider as the source of a scholarship staff added by hand.
create or replace view private.opportunity_cards as
  select o.id, o.type, o.title, o.role, o.employment_type, o.remote, o.description, o.status, o.closing_at,
         o.published_at, o.created_at, o.featured_at is not null as featured, o.sector_id, o.region_id, o.district_id,
         o.poster_member_id = (select auth.uid()) as is_mine,
         sec.name_en as sector_en, sec.name_sw as sector_sw,
         reg.name_en as region_en, reg.name_sw as region_sw, dis.name_en as district_en, dis.name_sw as district_sw,
         case when o.poster_member_id is null then null
              when seen.visible then o.poster_member_id end as poster_id,
         case when pls.name is not null then shown.source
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
         shown.source as public_source, pl.original_url as official_url, pl.fee_note, pl.search_hint as official_search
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
    select case when pls.key = 'by_hand' then coalesce(pl.employer, pls.name) else pls.name end as source) shown
  cross join lateral (
    select o.poster_member_id is not null
       and (not coalesce(p.hidden_from_directory, false) or access.is_connected(o.poster_member_id, (select auth.uid())))
       as visible) seen;
