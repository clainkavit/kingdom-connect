-- OPP-10 / O26: the Ministry index labels round 2's opening as its deadline.
-- Signed call, p. 3: https://www.moe.go.tz/cms-media?url=https%3A%2F%2Fcms.moe.go.tz%2Fstorage%2Fposts%2Fattachments%2FVjz8NmbcDbjHSHiVhkWBvii7UDOC5rwswfo2Iv49.pdf
-- Official schedule: https://admissions.g30.nagoya-u.ac.jp/admissions/undergraduate/
-- Fix just the still-waiting, unlinked draft with the old date; never publish or edit an approved opportunity.
-- Its external id remains tied to the source-card date, like the Ministry reader, to avoid a duplicate.
-- Scholarships currently expire by date, not time, so convey the precise cutoff in the summary too.
update public.public_listings l
set opens_on = date '2027-01-05',
    closing_on = date '2027-01-21',
    closing_time = time '06:00',
    summary = left(concat_ws(' ',
      'Round 2 opens 5 January and closes 21 January 2027 at 06:00 Tanzania time (12:00 JST); selected programmes only.',
      nullif(l.summary, '')), 500),
    translated_summary = left(concat_ws(' ',
      'Awamu ya pili inaanza tarehe 5 Januari na inafungwa tarehe 21 Januari 2027, 06:00 kwa saa za Tanzania (12:00 JST); ni kwa programu teule tu.',
      nullif(l.translated_summary, '')), 500),
    details = coalesce(l.details, '{}'::jsonb) || jsonb_build_object(
      'deadline_review', jsonb_build_object('card_date', '2027-01-05',
          'notice_date', '2027-01-21', 'notice_rolling', false))
from public.public_listing_sources s
where l.source_id = s.id and s.key = 'moe'
  and l.external_id = '01M780AKYNMRE18S9KHETJZGJW:2027-01-05'
  and l.closing_on = date '2027-01-05' and l.closing_time is null and l.opens_on is null
  and l.gone_at is null
  and l.status = 'waiting' and l.opportunity_id is null;
