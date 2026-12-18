begin;
select plan(6);

-- Enqueued pg_net requests are rolled back and never sent as part of this test.
select vault.create_secret('https://example.invalid', 'functions_url')
where not exists (select 1 from vault.decrypted_secrets where name = 'functions_url');
select vault.create_secret('test-service-key', 'service_role_key')
where not exists (select 1 from vault.decrypted_secrets where name = 'service_role_key');

select is(
  (select count(*)::integer from cron.job
   where jobname in ('import-public-listings-moe', 'import-public-listings-daad')),
  0, 'Independent Ministry and DAAD import schedules are removed'
);

select is(private.set_scholarship_links('moe',
  '[{"key":"test1","url":"https://example.invalid/notice","title":"Test notice"}]'::jsonb),
  1, 'A usable snapshot is stored');

select is(
  (select count(*)::integer from net.http_request_queue
   where url like '%/import-public-listings'
     and convert_from(body, 'UTF8')::jsonb = '{"source":"moe"}'::jsonb),
  1, 'A successful handoff enqueues exactly one source-specific import'
);

select throws_ok(
  $$select private.set_scholarship_links('moe', '[]'::jsonb)$$,
  'P0001', 'Refusing to replace scholarship links with an empty snapshot',
  'An empty result cannot replace a good snapshot'
);

select is(
  (select count(*)::integer from private.scholarship_links where source_key = 'moe'),
  1, 'The last good links survive an empty snapshot'
);

select is(
  (select count(*)::integer from net.http_request_queue
   where url like '%/import-public-listings'
     and convert_from(body, 'UTF8')::jsonb = '{"source":"moe"}'::jsonb),
  1, 'An empty result does not enqueue an import'
);

select * from finish();
rollback;
