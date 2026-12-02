-- A notice check that fails or runs out of time is recorded as failed and tried again a day later, behind notices
-- never checked, so one slow notice cannot hold up the rest of a source's list.

alter table private.scholarship_links drop constraint scholarship_links_outcome_check;
alter table private.scholarship_links
  add constraint scholarship_links_outcome_check check (outcome in ('listed', 'filtered', 'not_open', 'failed'));

create or replace function private.scholarship_links_to_check(source_key text, max int)
returns setof private.scholarship_links
language sql stable security definer set search_path = '' as $$
  select * from private.scholarship_links k
  where k.source_key = scholarship_links_to_check.source_key
    and (k.checked_at is null
         or (k.outcome = 'failed' and k.checked_at < now() - interval '1 day')
         or (k.outcome = 'not_open' and k.checked_at < now() - interval '7 days'))
  order by k.checked_at nulls first, k.url
  limit greatest(scholarship_links_to_check.max, 0);
$$;
