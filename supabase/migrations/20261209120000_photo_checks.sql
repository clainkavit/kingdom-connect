-- R33 (decided 2 Dec 2026, #407, PRD section 6 item 15, S05): the photos are checked on the member's device before they
-- are uploaded. The only thing stored is whether both checks ran; a request whose checks did not run shows
-- "Photo checks did not run" on A03. Staff read verification requests; members do not.

alter table public.verification_requests
  add column photo_checks_skipped boolean not null default false;

comment on column public.verification_requests.photo_checks_skipped is
  'True when the photo checks (R33) did not run on the face photo, the ID photo, or both, on the member''s device.';

create or replace function private.submit_registration(member uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  draft jsonb;
  chosen text[];
  request uuid;
  face_path text := member::text || '/face';
  id_path text := member::text || '/id';
  typed text;
begin
  if not exists (select 1 from public.members where id = member and status in ('pending', 'signed_in')) then
    return 'not_editable';
  end if;
  if exists (select 1 from public.verification_requests
             where member_id = member and level = 1 and status = 'pending') then
    return 'already_submitted';
  end if;
  select data into draft from public.registration_drafts where member_id = member for update;
  if draft is null then
    return 'no_draft';
  end if;
  chosen := private.draft_categories(draft);
  if coalesce(trim(draft ->> 'fullName'), '') = ''
     or coalesce(trim(draft ->> 'address'), '') = ''
     or cardinality(chosen) = 0
     or not chosen <@ array['professional', 'businessperson', 'other']
     or coalesce(draft ->> 'districtId', '') !~ '^[0-9a-f-]{36}$'
     or coalesce(draft ->> 'regionId', '') !~ '^[0-9a-f-]{36}$'
     or not exists (select 1 from public.districts
                    where id = (draft ->> 'districtId')::uuid and region_id = (draft ->> 'regionId')::uuid) then
    return 'incomplete';
  end if;
  if (select p.phone from public.member_private p where p.member_id = member) is null then
    typed := regexp_replace(coalesce(draft ->> 'phone', ''), '[\s()-]', '', 'g');
    if typed ~ '^0[67][0-9]{8}$' then typed := '+255' || substr(typed, 2);
    elsif typed ~ '^\+?255[0-9]{9}$' then typed := '+255' || right(typed, 9);
    end if;
    if typed !~ '^\+255[0-9]{9}$' then
      return 'missing_phone';
    end if;
    update public.member_private set phone = typed where member_id = member;
  end if;
  if not exists (select 1 from public.member_private where member_id = member and id_fingerprint is not null) then
    return 'missing_identity';
  end if;
  if (select count(*) from storage.objects
      where bucket_id = 'identity-documents' and name in (face_path, id_path)) < 2 then
    return 'missing_photos';
  end if;
  if exists (select 1 from unnest(array['terms', 'privacy']) k
             where access.current_legal_text_id(k) is not null
               and not exists (select 1 from public.legal_acceptances a
                               where a.member_id = member and a.legal_text_id = access.current_legal_text_id(k))) then
    return 'legal_not_accepted';
  end if;

  update public.members set categories = chosen where id = member;
  update public.member_private set address = draft ->> 'address' where member_id = member;
  insert into public.profiles (member_id, full_name, region_id, district_id, profession, certifications,
                               study_institution, study_course, study_year, category_details)
  values (member, draft ->> 'fullName', (draft ->> 'regionId')::uuid, (draft ->> 'districtId')::uuid,
          draft #>> '{categoryDetails,profession}', draft #>> '{categoryDetails,certifications}',
          draft #>> '{study,institution}', draft #>> '{study,course}', (draft #>> '{study,year}')::int,
          coalesce(draft -> 'categoryDetails', '{}'))
  on conflict (member_id) do update set
    full_name = excluded.full_name, region_id = excluded.region_id, district_id = excluded.district_id,
    profession = excluded.profession, certifications = excluded.certifications,
    study_institution = excluded.study_institution, study_course = excluded.study_course,
    study_year = excluded.study_year, category_details = excluded.category_details;

  insert into public.verification_requests (member_id, level, duplicate_suspected_of, photo_checks_skipped)
  values (member, 1, (select (after ->> 'duplicate_of')::uuid from private.audit_log
                      where action = 'registration.duplicate_id' and target_id = member and after ? 'duplicate_of'
                      order by created_at desc limit 1),
          coalesce(draft #>> '{photoChecks,face}', '') <> 'passed'
            or coalesce(draft #>> '{photoChecks,id}', '') <> 'passed')
  returning id into request;
  insert into public.verification_documents (request_id, kind, storage_path) values
    (request, 'face_photo', face_path), (request, 'id_photo', id_path);

  update public.members set status = 'pending' where id = member and status = 'signed_in';
  update public.registration_drafts set submitted_at = now() where member_id = member;
  perform private.notify(member, 'A1', '{}');
  return 'ok';
end $$;
