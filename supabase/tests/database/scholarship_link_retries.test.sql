begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select private.set_scholarship_links('daad', jsonb_build_array(
  jsonb_build_object('url', 'https://www2.daad.de/a?id=1', 'key', 'D1', 'title', 'Slow notice'),
  jsonb_build_object('url', 'https://www2.daad.de/a?id=2', 'key', 'D2', 'title', 'Second notice'),
  jsonb_build_object('url', 'https://www2.daad.de/a?id=3', 'key', 'D3', 'title', 'Third notice')));

select lives_ok($$ select private.mark_scholarship_link('daad', 'https://www2.daad.de/a?id=1', 'failed') $$,
  'a check that failed or ran out of time is recorded');
select is((select array_agg(title order by title) from private.scholarship_links_to_check('daad', 10)),
  array['Second notice', 'Third notice'], 'a failed notice is not tried again the same day');

update private.scholarship_links set checked_at = now() - interval '25 hours' where url like '%id=1';
select is((select array_agg(title) from private.scholarship_links_to_check('daad', 10)),
  array['Second notice', 'Third notice', 'Slow notice'],
  'it is tried again a day later, after notices never checked');
select is((select array_agg(title) from private.scholarship_links_to_check('daad', 2)),
  array['Second notice', 'Third notice'], 'so a notice that keeps failing never blocks the others');

select private.set_scholarship_links('daad', jsonb_build_array(
  jsonb_build_object('url', 'https://www2.daad.de/a?id=1', 'key', 'D1', 'title', 'Slow notice'),
  jsonb_build_object('url', 'https://www2.daad.de/a?id=2', 'key', 'D2', 'title', 'Second notice'),
  jsonb_build_object('url', 'https://www2.daad.de/a?id=3', 'key', 'D3', 'title', 'Third notice')));
select is((select outcome from private.scholarship_links where url like '%id=1'), 'failed',
  'collecting the list again keeps the failure');

select * from finish();
rollback;
