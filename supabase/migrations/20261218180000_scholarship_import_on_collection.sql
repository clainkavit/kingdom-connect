-- Start the scholarship import only after the collector's replacement snapshot commits.
-- A delayed GitHub Actions schedule can no longer make these daily imports run too early.
create or replace function private.set_scholarship_links(source_key text, links jsonb) returns int
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  kept int;
  functions_url text;
  service_key text;
begin
  if set_scholarship_links.source_key is null or set_scholarship_links.source_key not in ('moe', 'daad') then
    raise exception 'Unsupported scholarship collector source';
  end if;
  if jsonb_typeof(links) is distinct from 'array' then
    raise exception 'Expected an array of scholarship links';
  end if;
  if jsonb_array_length(links) = 0 then
    raise exception 'Refusing to replace scholarship links with an empty snapshot';
  end if;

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
  select decrypted_secret into functions_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into service_key from vault.decrypted_secrets where name = 'service_role_key';
  if nullif(btrim(functions_url), '') is not null and nullif(btrim(service_key), '') is not null then
    -- pg_net sends only after commit, so the importer reads the new snapshot.
    perform net.http_post(
      url := rtrim(functions_url, '/') || '/import-public-listings',
      headers := jsonb_build_object('Content-Type', 'application/json',
                                   'Authorization', 'Bearer ' || service_key),
      body := jsonb_build_object('source', set_scholarship_links.source_key),
      timeout_milliseconds := 150000
    );
  else
    raise warning 'Scholarship links stored, but the import Vault configuration is missing';
  end if;
  return kept;
end;
$$;

-- Keep other public listing schedules unchanged.
select cron.unschedule(jobid)
from cron.job
where jobname in ('import-public-listings-moe', 'import-public-listings-daad');
