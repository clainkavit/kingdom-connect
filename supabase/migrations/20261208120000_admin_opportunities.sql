-- O28 (#411): the admin Opportunities page (A22). Staff list every opportunity but drafts, in three tabs:
-- member posts, admin posts and public listings (posts published from the daily import or added by hand).

create function access.admin_opportunities(tab text, query text, page int)
returns table (id uuid, title text, type text, poster text, status text, posted_at timestamptz,
               closing_at date, total int)
language sql stable security definer set search_path = '' as $$
  with rows as (
    select o.id, o.title, o.type,
           case
             when pls.id is not null then pls.name
             when o.poster_staff_id is not null then s.full_name
             else coalesce(b.name, p.full_name, m.username::text)
           end as poster,
           case
             when o.status = 'pending_review' then 'waiting'
             when o.status = 'hidden' then 'hidden'
             when o.status = 'removed' then 'removed'
             when o.status in ('closed', 'expired') then 'closed'
             when o.closing_at < private.tanzania_today() then 'closed'
             else 'live'
           end as status,
           coalesce(o.published_at, o.created_at) as posted_at,
           o.closing_at,
           pl.title as source_title,
           pl.translated_title
    from public.opportunities o
    left join public.public_listings pl on pl.opportunity_id = o.id
    left join public.public_listing_sources pls on pls.id = pl.source_id
    left join public.staff s on s.id = o.poster_staff_id
    left join public.members m on m.id = o.poster_member_id
    left join public.profiles p on p.member_id = o.poster_member_id
    left join public.businesses b on b.member_id = o.poster_member_id and b.status = 'approved'
    where (select access.is_staff())
      and o.status <> 'draft'
      and case admin_opportunities.tab
            when 'member' then o.poster_member_id is not null
            when 'admin' then o.poster_staff_id is not null and pl.id is null
            when 'public' then pl.id is not null
            else false
          end
  )
  select r.id, r.title, r.type, r.poster, r.status, r.posted_at, r.closing_at, (count(*) over ())::int
  from rows r
  where nullif(btrim(coalesce(query, '')), '') is null
     or strpos(lower(r.title), lower(btrim(query))) > 0
     or strpos(lower(coalesce(r.source_title, '')), lower(btrim(query))) > 0
     or strpos(lower(coalesce(r.translated_title, '')), lower(btrim(query))) > 0
  order by r.posted_at desc, r.id
  limit 20 offset greatest(coalesce(page, 0), 0) * 20;
$$;

revoke all on function access.admin_opportunities(text, text, int) from public, anon;
grant execute on function access.admin_opportunities(text, text, int) to authenticated;

create function public.admin_opportunities(tab text, query text default null, page int default 0)
returns table (id uuid, title text, type text, poster text, status text, posted_at timestamptz,
               closing_at date, total int)
language sql stable security invoker set search_path = '' as $$
  select * from access.admin_opportunities(tab, query, page);
$$;

revoke all on function public.admin_opportunities(text, text, int) from public, anon;
grant execute on function public.admin_opportunities(text, text, int) to authenticated;
