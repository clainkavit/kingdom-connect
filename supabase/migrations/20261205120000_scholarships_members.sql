-- O27: what members see of a Scholarship / Fellowship (OPP-10, #389). The list and the detail carry its details
-- (provider, level, field of study, place, pay, Who can apply, rolling), the list filters by level and field, search
-- matches the provider and field, and Scan matches the member's study course against the field and their year of
-- study against the level.
--
-- is_mine is now false, not null, for a staff post: "not is_mine" dropped every staff post, so public listings never
-- reached Scan or got Scan's reasons on the list, although OPP-9 says an approved listing shows in Scan.

alter table public.fields_of_study add column keywords text[] not null default '{}';
update public.fields_of_study f set keywords = k.words
from (values
  ('Agriculture and food', array['agricultur', 'agronom', 'food', 'farm', 'veterinar', 'livestock', 'fisher',
                                 'horticultur', 'kilimo']),
  ('Arts and humanities', array['art', 'histor', 'literature', 'language', 'linguistic', 'philosoph', 'theolog',
                                'music', 'design', 'journalism', 'media']),
  ('Business and economics', array['business', 'econom', 'account', 'financ', 'marketing', 'management', 'commerce',
                                   'procurement', 'bank', 'mba']),
  ('Computing and IT', array['computer', 'computing', 'software', 'informati', 'data', 'ict', 'cyber', 'network']),
  ('Education', array['education', 'teaching', 'teacher', 'pedagog', 'ualimu']),
  ('Engineering and technology', array['engineer', 'technolog', 'mechanic', 'electric', 'civil', 'architect',
                                       'mining', 'petroleum']),
  ('Environment and natural resources', array['environment', 'climate', 'forest', 'wildlife', 'natural resource',
                                              'geolog', 'water', 'energy']),
  ('Health and medicine', array['medicine', 'medical', 'mbbs', 'md', 'nurs', 'pharma', 'clinical', 'health',
                                'dental', 'dentist', 'laborator', 'public health', 'midwif', 'surgery']),
  ('Law', array['law', 'legal', 'llb', 'sheria']),
  ('Mathematics and statistics', array['mathemat', 'statistic', 'actuar']),
  ('Natural sciences', array['physics', 'chemistr', 'biolog', 'science', 'botany', 'zoology', 'biochem']),
  ('Social sciences', array['sociolog', 'psycholog', 'anthropolog', 'social', 'political', 'international relations',
                            'development studies']),
  ('Public policy and development', array['public policy', 'public administration', 'governance', 'development',
                                          'policy'])
) as k (name, words)
where f.name_en = k.name;

insert into public.matching_settings (feature, signal, points) values ('scan', 'scholarship_study', 20)
on conflict (feature, signal) do nothing;

create or replace view private.opportunity_cards as
  select o.id, o.type, o.title, o.role, o.employment_type, o.remote, o.description, o.status, o.closing_at,
         o.published_at, o.created_at, o.featured_at is not null as featured, o.sector_id, o.region_id, o.district_id,
         coalesce(o.poster_member_id = (select auth.uid()), false) as is_mine,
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
         shown.source as public_source, pl.original_url as official_url, pl.fee_note, pl.search_hint as official_search,
         sd.level as scholarship_level, sd.field_of_study_id as scholarship_field_id,
         case when sd.opportunity_id is not null then jsonb_build_object(
           'provider', sd.provider, 'level', sd.level, 'field_id', sd.field_of_study_id, 'field_en', fos.name_en,
           'field_sw', fos.name_sw, 'place', sd.place, 'country', sd.country, 'pays', sd.pays,
           'who_can_apply', sd.who_can_apply, 'rolling', sd.rolling) end as scholarship,
         concat_ws(' ', sd.provider, fos.name_en, fos.name_sw, sd.country) as scholarship_words
  from public.opportunities o
  left join public.sectors sec on sec.id = o.sector_id
  left join public.regions reg on reg.id = o.region_id
  left join public.districts dis on dis.id = o.district_id
  left join public.members m on m.id = o.poster_member_id
  left join public.profiles p on p.member_id = o.poster_member_id
  left join public.businesses b on b.member_id = o.poster_member_id and b.status = 'approved'
  left join public.public_listings pl on pl.opportunity_id = o.id
  left join public.public_listing_sources pls on pls.id = pl.source_id
  left join public.scholarship_details sd on sd.opportunity_id = o.id
  left join public.fields_of_study fos on fos.id = sd.field_of_study_id
  cross join lateral (
    select case when pls.key = 'by_hand' then coalesce(pl.employer, pls.name) else pls.name end as source) shown
  cross join lateral (
    select o.poster_member_id is not null
       and (not coalesce(p.hidden_from_directory, false) or access.is_connected(o.poster_member_id, (select auth.uid())))
       as visible) seen;

drop function public.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text);
drop function access.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text);
drop function public.opportunity_detail(uuid);
drop function access.opportunity_detail(uuid);

create function access.opportunity_list(kind text default null, region uuid default null,
                                        district uuid default null, remote_only boolean default false,
                                        sector uuid default null, employment text default null,
                                        posted_within int default null, page int default 0,
                                        best boolean default false, q text default null,
                                        level text default null, field uuid default null)
returns table (id uuid, type text, title text, role text, employment_type text, remote boolean, region_en text,
               region_sw text, district_en text, district_sw text, sector_id uuid, sector_en text, sector_sw text,
               closing_at date, published_at timestamptz, featured boolean, poster_id uuid, poster_name text,
               is_mine boolean, skills text[], skills_total int, skills_matched int, summary text,
               skills_mine text[], poster_verified boolean, reasons jsonb, public_source text, scholarship jsonb)
language sql stable security definer set search_path = '' as $$
  select p.id, p.type, p.title, p.role, p.employment_type, p.remote, p.region_en, p.region_sw, p.district_en,
         p.district_sw, p.sector_id, p.sector_en, p.sector_sw, p.closing_at, p.published_at, p.featured,
         case when (select access.is_member()) then p.poster_id end,
         p.poster_name, p.is_mine, p.skills, p.total, p.matched,
         left(btrim(regexp_replace(coalesce(p.description, ''), '\s+', ' ', 'g')), 180), p.mine,
         exists (select 1 from public.businesses b
                 where b.member_id = p.poster_id and b.status = 'approved' and b.level >= 2),
         x.reasons, p.public_source, p.scholarship
  from (
    select c.*, m.total, m.matched, m.mine,
           row_number() over (
             order by case when coalesce(opportunity_list.best, false) then m.matched end desc nulls last,
                      case when coalesce(opportunity_list.best, false) and m.total > 0
                           then m.matched::numeric / m.total end desc nulls last,
                      c.featured desc, c.published_at desc, c.id) as ord
    from private.opportunity_cards c
    cross join lateral (
      select count(*)::int as total,
             count(*) filter (where mine.has)::int as matched,
             coalesce(array_agg(sk.name::text order by sk.name) filter (where mine.has), '{}') as mine
      from public.opportunity_skills os
      join public.skills sk on sk.id = os.skill_id
      cross join lateral (
        select exists (select 1 from public.profile_skills ps
                       where ps.member_id = (select auth.uid()) and ps.skill_id = os.skill_id) as has) mine
      where os.opportunity_id = c.id) m
    where (select access.can_read_listings()) and c.status = 'published' and c.open_now
      and c.listable
      and (opportunity_list.kind is null or c.type = opportunity_list.kind)
      and (not coalesce(opportunity_list.remote_only, false) or c.remote)
      and (opportunity_list.region is null or c.region_id = opportunity_list.region)
      and (opportunity_list.district is null or c.district_id = opportunity_list.district)
      and (opportunity_list.sector is null or c.sector_id = opportunity_list.sector)
      and (opportunity_list.employment is null or c.employment_type = opportunity_list.employment)
      and (opportunity_list.level is null or c.scholarship_level = opportunity_list.level)
      and (opportunity_list.field is null or c.scholarship_field_id = opportunity_list.field)
      and (opportunity_list.posted_within is null
           or c.published_at >= now() - make_interval(days => greatest(opportunity_list.posted_within, 0)))
      and (btrim(coalesce(opportunity_list.q, '')) = ''
           or private.has_all_words(concat_ws(' ', c.title, c.role, c.description, c.poster_name, c.region_en,
                                              c.region_sw, c.district_en, c.district_sw,
                                              array_to_string(c.skills, ' '), c.scholarship_words),
                                    opportunity_list.q))
    order by ord
    limit 20 offset greatest(coalesce(opportunity_list.page, 0), 0) * 20
  ) p
  left join lateral (
    select o.reasons from private.opportunity_match(p.id, (select auth.uid())) o
    where (select access.is_member()) and not p.is_mine and o.listed) x on true
  order by p.ord;
$$;
revoke all on function access.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text, text,
                                               uuid) from public, anon;
grant execute on function access.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text,
                                                  text, uuid) to authenticated;

create function public.opportunity_list(kind text default null, region uuid default null, district uuid default null,
                                        remote_only boolean default false, sector uuid default null,
                                        employment text default null, posted_within int default null,
                                        page int default 0, best boolean default false, q text default null,
                                        level text default null, field uuid default null)
returns table (id uuid, type text, title text, role text, employment_type text, remote boolean, region_en text,
               region_sw text, district_en text, district_sw text, sector_id uuid, sector_en text, sector_sw text,
               closing_at date, published_at timestamptz, featured boolean, poster_id uuid, poster_name text,
               is_mine boolean, skills text[], skills_total int, skills_matched int, summary text,
               skills_mine text[], poster_verified boolean, reasons jsonb, public_source text, scholarship jsonb)
language sql stable security invoker set search_path = '' as $$
  select * from access.opportunity_list(kind, region, district, remote_only, sector, employment, posted_within, page,
                                        best, q, level, field);
$$;
revoke all on function public.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text, text,
                                               uuid) from public, anon;
grant execute on function public.opportunity_list(text, uuid, uuid, boolean, uuid, text, int, int, boolean, text,
                                                  text, uuid) to authenticated;

-- The official link and what to search for go only to verified members.
create function access.opportunity_detail(opportunity uuid)
returns table (id uuid, type text, title text, role text, employment_type text, remote boolean, description text,
               status text, region_en text, region_sw text, district_en text, district_sw text, sector_id uuid,
               sector_en text, sector_sw text, closing_at date, published_at timestamptz, featured boolean,
               poster_id uuid, poster_name text, is_mine boolean, skills text[], read_only boolean,
               public_source text, official_url text, fee_note text, official_search text, scholarship jsonb)
language sql stable security definer set search_path = '' as $$
  select c.id, c.type, c.title, c.role, c.employment_type, c.remote, c.description, c.status, c.region_en,
         c.region_sw, c.district_en, c.district_sw, c.sector_id, c.sector_en, c.sector_sw, c.closing_at,
         c.published_at, c.featured, case when (select access.is_member()) then c.poster_id end, c.poster_name,
         c.is_mine, c.skills, c.status <> 'published' or not c.open_now,
         c.public_source, case when (select access.is_member()) then c.official_url end, c.fee_note,
         case when (select access.is_member()) then c.official_search end, c.scholarship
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
               public_source text, official_url text, fee_note text, official_search text, scholarship jsonb)
language sql stable security invoker set search_path = '' as $$ select * from access.opportunity_detail(opportunity); $$;
revoke all on function public.opportunity_detail(uuid) from public, anon;
grant execute on function public.opportunity_detail(uuid) to authenticated;

-- Scan for a scholarship: the member's study course contains a word of its field (or the field is Any field), and
-- their year of study fits its level (Master's and PhD from the third year; any year for the others). It scores the
-- 'scholarship_study' setting, so a fitting scholarship reaches Scan's minimum without skills or a place.
create or replace function private.opportunity_match(opportunity uuid, member uuid)
returns table (score int, reasons jsonb, listed boolean)
language sql stable security definer set search_path = '' as $$
  with me as (
    select p.member_id, p.region_id, p.district_id, lower(nullif(btrim(coalesce(p.profession, '')), '')) as profession,
           (nullif(btrim(coalesce(p.study_institution, '')), '') is not null
            and nullif(btrim(coalesce(p.study_course, '')), '') is not null) as has_study,
           lower(coalesce(p.study_course, '')) as course, p.study_year,
           b.sector_id as business_sector
    from public.profiles p
    left join public.businesses b on b.member_id = p.member_id and b.status = 'approved'
    where p.member_id = opportunity_match.member
  ),
  cfg as (select s.signal, s.points from public.matching_settings s where s.feature = 'scan'),
  post as (
    select o.id, o.type, o.employment_type, o.remote, o.region_id, o.district_id, o.sector_id,
           sec.name_en as sector_en, sec.name_sw as sector_sw,
           sd.level as scholarship_level, fos.name_en as field_en, fos.keywords as field_words
    from public.opportunities o
    left join public.sectors sec on sec.id = o.sector_id
    left join public.scholarship_details sd on sd.opportunity_id = o.id
    left join public.fields_of_study fos on fos.id = sd.field_of_study_id
    where o.id = opportunity_match.opportunity
  ),
  scored as (
    select m.skill_names,
           least(m.skill_count, (select points from cfg where signal = 'skill_max'))
             * (select points from cfg where signal = 'skill_each') as pts_skill,
           case when c.sector_id = me.business_sector
                  or (me.profession is not null
                      and (lower(c.sector_en) = me.profession or lower(c.sector_sw) = me.profession))
                then (select points from cfg where signal = 'sector') else 0 end as pts_sector,
           greatest(
             case when c.district_id is not null and c.district_id = me.district_id
                  then (select points from cfg where signal = 'location_district') else 0 end,
             case when c.region_id is not null and c.region_id = me.region_id
                  then (select points from cfg where signal = 'location_region') else 0 end,
             case when c.remote then (select points from cfg where signal = 'location_remote') else 0 end) as pts_location,
           case when me.has_study and c.type = 'job' and c.employment_type = 'internship'
                  then (select points from cfg where signal = 'study')
                when me.has_study and c.type = 'scholarship'
                     and (c.field_en = 'Any field'
                          or exists (select 1 from unnest(coalesce(c.field_words, '{}')) w
                                     where me.course ~ ('(^|[^a-z])' || w)))
                     and (c.scholarship_level not in ('masters', 'phd') or coalesce(me.study_year, 3) >= 3)
                  then coalesce((select points from cfg where signal = 'scholarship_study'), 20)
                else 0 end as pts_study,
           case when c.district_id is not null and c.district_id = me.district_id then 'district'
                when c.region_id is not null and c.region_id = me.region_id then 'region'
                when c.remote then 'remote' end as location_kind
    from post c
    cross join me
    cross join lateral (
      select coalesce(array_agg(sk.name::text order by sk.name), '{}') as skill_names, count(*)::int as skill_count
      from public.opportunity_skills os
      join public.profile_skills ps on ps.skill_id = os.skill_id and ps.member_id = me.member_id
      join public.skills sk on sk.id = os.skill_id
      where os.opportunity_id = c.id) m
  )
  select s.pts_skill + s.pts_sector + s.pts_location + s.pts_study,
         coalesce((select jsonb_agg(jsonb_build_object('code', r.code, 'points', r.pts, 'detail', r.detail) order by r.pts desc, r.ord)
                   from (select * from (values
                          (1, 'skills', s.pts_skill, jsonb_build_object('skills', to_jsonb(s.skill_names))),
                          (2, 'sector', s.pts_sector, '{}'::jsonb),
                          (3, 'location', s.pts_location, jsonb_build_object('kind', s.location_kind)),
                          (4, 'study', s.pts_study, '{}'::jsonb)) v (ord, code, pts, detail)
                         where v.pts > 0 order by v.pts desc, v.ord limit 2) r), '[]'::jsonb),
         s.pts_skill + s.pts_sector + s.pts_location + s.pts_study >= (select points from cfg where signal = 'minimum')
  from scored s;
$$;
revoke all on function private.opportunity_match(uuid, uuid) from public, anon, authenticated;
