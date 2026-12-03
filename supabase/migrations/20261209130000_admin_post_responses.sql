-- O29 (#412, decided 2 Dec 2026 in #404, PRD OPP-3, screen A23): staff see and decide the responses to admin posts.
-- access.runs_opportunity() already lets any staff account read, shortlist and decline responses on a post with a
-- poster_staff_id, and never on a member's post. Hired is added here: on an admin post it marks the response Hired and
-- sends O15. No engagement is made, because work references are between members (decided 3 Dec 2026 in #412).

create or replace function access.mark_hired(response uuid) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  found_response public.responses;
  post public.opportunities;
begin
  select * into found_response from public.responses r where r.id = response for update;
  if not found then return 'not_found'; end if;
  select * into post from public.opportunities o where o.id = found_response.opportunity_id;
  if (select access.is_staff()) and post.poster_staff_id is not null then
    if found_response.status <> 'shortlisted' then return 'not_allowed'; end if;
    update public.responses set status = 'hired', decided_at = now() where id = response;
    perform private.notify(found_response.member_id, 'O15',
      jsonb_build_object('title', post.title, 'opportunity_id', post.id::text));
    return 'ok';
  end if;
  if not (select access.is_member()) or post.poster_member_id is distinct from auth.uid() then
    return 'not_found';
  end if;
  if found_response.status <> 'shortlisted' then return 'not_allowed'; end if;
  update public.responses set status = 'hired', decided_at = now() where id = response;
  insert into public.engagements (opportunity_id, response_id, poster_member_id, worker_member_id)
  values (post.id, response, post.poster_member_id, found_response.member_id);
  perform private.notify(found_response.member_id, 'O11', jsonb_build_object(
    'title', post.title, 'name', coalesce((select p.full_name from public.profiles p where p.member_id = auth.uid()), ''),
    'opportunity_id', post.id::text));
  return 'ok';
end $$;
