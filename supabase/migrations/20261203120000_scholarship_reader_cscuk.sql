-- O25: the Commonwealth Scholarship Commission has a reader, so it is switched on and read daily at 05:50 Tanzania
-- time (02:50 UTC), after the job and tender sources.

update public.public_listing_sources set reader_ready = true, active = true where key = 'cscuk';

select cron.schedule('import-public-listings-cscuk', '50 2 * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'functions_url')
      || '/import-public-listings',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')),
    body := jsonb_build_object('source', 'cscuk'),
    timeout_milliseconds := 150000)
$job$);
