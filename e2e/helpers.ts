import { compareVersions, LOCAL_SUPABASE, reacceptKinds } from "@kingdom-connect/shared";
import { LOCAL_SERVICE_ROLE_KEY } from "@kingdom-connect/shared/src/local-dev";

export { LOCAL_SERVICE_ROLE_KEY };
import { expect, type Page } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";

export const TEST_PASSWORD = "kingdom-test-only";
const MAILPIT = "http://localhost:54324";

type MailpitMessage = { ID: string; Created: string; Subject: string; Snippet: string };

export async function nextEmail(to: string, after: Date, subject: RegExp): Promise<MailpitMessage> {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
        const { messages } = (await res.json()) as { messages: MailpitMessage[] };
        found = messages.find((m) => new Date(m.Created) >= after && subject.test(m.Subject));
        return Boolean(found);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return found!;
}

/** The first link in an email, read from its HTML. */
export async function linkInEmail(to: string, after: Date, subject: RegExp): Promise<string> {
  const email = await nextEmail(to, after, subject);
  const res = await fetch(`${MAILPIT}/api/v1/message/${email.ID}`);
  const { HTML } = (await res.json()) as { HTML: string };
  return HTML.match(/href="([^"]+)"/)![1]!.replace(/&amp;/g, "&");
}

export async function nextCode(to: string, after: Date): Promise<string> {
  const email = await nextEmail(to, after, /code|msimbo/i);
  return email.Snippet.match(/\b(\d{6})\b/)![1]!;
}

export async function createMember(
  username: string,
  { acceptTexts = true } = {},
): Promise<{ email: string; id: string }> {
  const email = `${username.replace(/_/g, ".")}@example.test`;
  const headers = {
    apikey: LOCAL_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${LOCAL_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };
  const user = await fetch(`${LOCAL_SUPABASE.url}/auth/v1/admin/users`, {
    method: "POST",
    headers,
    body: JSON.stringify({ email, password: TEST_PASSWORD, email_confirm: true }),
  }).then((r) => r.json());
  const res = await fetch(`${LOCAL_SUPABASE.url}/rest/v1/members`, {
    method: "POST",
    headers,
    body: JSON.stringify({ id: user.id, username, status: "approved" }),
  });
  expect(res.ok).toBe(true);
  const contact = await fetch(`${LOCAL_SUPABASE.url}/rest/v1/member_private`, {
    method: "POST",
    headers,
    body: JSON.stringify({ member_id: user.id, email, phone: "+255700000000" }),
  });
  expect(contact.ok).toBe(true);
  if (acceptTexts) await acceptCurrentTexts([user.id]);
  return { email, id: user.id };
}

/** The first box of the member login form, which takes a username, phone or email (12 Nov 2026). */
export const memberLoginLabel = {
  en: "Username, phone or email",
  sw: "Jina la mtumiaji, simu au barua pepe",
} as const;

export async function logIn(
  page: Page,
  field: "Username" | "Email" | "Jina la mtumiaji",
  value: string,
  password = TEST_PASSWORD,
) {
  const label = {
    Username: memberLoginLabel.en,
    "Jina la mtumiaji": memberLoginLabel.sw,
    Email: "Email",
  }[field];
  await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByLabel(/^(Password|Nenosiri)$/).fill(password);
  await page.getByRole("button", { name: /^(Log in|Ingia)$/ }).click();
}

export async function enterCode(page: Page, code: string) {
  await page.getByLabel("Email code").fill(code);
  await page.getByRole("button", { name: "Verify" }).click();
}

const db = postgres(
  process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  {
    max: 1,
  },
);

export async function notify(memberId: string, kind: string, payload: Record<string, unknown>) {
  await db`select private.notify(${memberId}, ${kind}, ${db.json(payload as never)})`;
}

/** Sends every queued email, batch after batch, as the per-minute job would over time. */
export async function sendQueuedEmails() {
  for (let batch = 0; batch < 20; batch++) {
    const res = await fetch(`${LOCAL_SUPABASE.url}/functions/v1/send-notification-emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOCAL_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    expect(res.ok).toBe(true);
    const counts = (await res.json()) as { sent: number; skipped: number; failed: number };
    if (counts.sent + counts.skipped + counts.failed === 0) return;
  }
}

export async function emailsTo(to: string, after: Date): Promise<{ Subject: string }[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  const { messages } = (await res.json()) as { messages: (MailpitMessage & { Subject: string })[] };
  return messages.filter((m) => new Date(m.Created) >= after);
}

export async function signInAs(page: Page, username: string, email: string) {
  await page.goto("/login");
  const sentAfter = new Date();
  await logIn(page, "Username", username);
  await enterCode(page, await nextCode(email, sentAfter));
  await expect(page.getByRole("navigation", { name: /Member menu|Member tabs/ })).toBeVisible();
}

const serviceHeaders = {
  apikey: LOCAL_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${LOCAL_SERVICE_ROLE_KEY}`,
  "Content-Type": "application/json",
};

/** Records that test members accepted the current terms and privacy notice, so S07 stays out of the way. */
export async function acceptCurrentTexts(memberIds: string[]) {
  const texts: { id: string; kind: string; version: string }[] = await fetch(
    `${LOCAL_SUPABASE.url}/rest/v1/legal_texts?kind=in.(${reacceptKinds.join(",")})&effective_at=lte.${new Date().toISOString()}&select=id,kind,version`,
    { headers: serviceHeaders },
  ).then((r) => r.json());
  const current = reacceptKinds
    .map(
      (kind) =>
        texts
          .filter((t) => t.kind === kind)
          .sort((a, b) => compareVersions(a.version, b.version))[0],
    )
    .filter((t): t is { id: string; kind: string; version: string } => Boolean(t));
  for (const memberId of memberIds) {
    for (const text of current) {
      const res = await fetch(`${LOCAL_SUPABASE.url}/rest/v1/legal_acceptances`, {
        method: "POST",
        headers: serviceHeaders,
        body: JSON.stringify({
          member_id: memberId,
          legal_text_id: text.id,
          context_type: "reaccept",
        }),
      });
      if (!res.ok && res.status !== 409)
        throw new Error(`accepting ${text.kind} failed: ${res.status} ${await res.text()}`);
    }
  }
}

/** A fresh Applicant with a submitted application (ID saved, both photo files recorded), ready for the queue. */
export async function createApplication(username: string, idNumber: string) {
  const { id, email } = await createMember(username, { acceptTexts: false });
  await db`update public.members set status = 'pending' where id = ${id}`;
  await db`select private.set_identity(${id}, 'passport', ${idNumber})`;
  await db`insert into storage.objects (bucket_id, name) values
    ('identity-documents', ${`${id}/face`}), ('identity-documents', ${`${id}/id`})`;
  const [place] = await db`select id, region_id from public.districts limit 1`;
  const draft = {
    fullName: "Queue Applicant",
    category: "other",
    address: "Plot 9, Test Street",
    regionId: place!.region_id,
    districtId: place!.id,
    categoryDetails: { description: "Tailor" },
    idType: "passport",
    identitySaved: true,
    facePhoto: true,
    idPhoto: true,
    acceptTerms: true,
    acceptPrivacy: true,
  };
  await db`insert into public.registration_drafts (member_id, step, data)
    values (${id}, 6, ${db.json(draft)})`;
  await acceptCurrentTexts([id]);
  const [result] = await db`select private.submit_registration(${id}) as result`;
  expect(result!.result).toBe("ok");
  return { id, email };
}

export async function auditActions(targetId: string): Promise<string[]> {
  const rows =
    await db`select action from private.audit_log where target_id = ${targetId} order by created_at`;
  return rows.map((r) => r.action as string);
}

export async function userIdByEmail(email: string): Promise<string> {
  const [row] = await db`select id from auth.users where lower(email) = ${email.toLowerCase()}`;
  return row!.id as string;
}

/** A reset link a Super Administrator has approved, as the staff member would open it (R30). */
export async function approvedResetLink(email: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(token).digest("hex");
  await db`select private.request_staff_reset(${email}, null)`;
  const [row] = await db`
    update private.staff_resets set status = 'sent', decided_at = now(), token_hash = ${hash},
      link_expires_at = now() + interval '24 hours',
      decided_by = (select id from public.staff where role = 'super_admin' and active limit 1)
    where staff_id = (select id from auth.users where lower(email) = ${email.toLowerCase()})
      and status = 'waiting'
    returning id`;
  return `/set-password?reset=${row!.id}&token=${token}`;
}

/** A waiting reset request and a locked staff account, for the Staff accounts card (R30). */
export async function staffNeedingHelp(): Promise<void> {
  const stamp = Date.now();
  await db`select private.request_staff_reset(${await createStaff(`Asha Kombo ${stamp}`)}, null)`;
  const locked = await createStaff(`Joseph Mrema ${stamp}`);
  await db`insert into private.login_attempts (identifier, user_id, failed_count, locked_until)
    select 'email:' || ${locked}, id, 5, now() + interval '15 minutes' from auth.users where email = ${locked}`;
}

/** The HTML and text of an email, together. */
export async function emailBody(to: string, after: Date, subject: RegExp): Promise<string> {
  const email = await nextEmail(to, after, subject);
  const res = await fetch(`${MAILPIT}/api/v1/message/${email.ID}`);
  const { HTML, Text } = (await res.json()) as { HTML: string; Text: string };
  return `${HTML}
${Text}`;
}

/** The first web address in a plain-text email. */
export async function urlInTextEmail(to: string, after: Date, subject: RegExp): Promise<string> {
  const email = await nextEmail(to, after, subject);
  const res = await fetch(`${MAILPIT}/api/v1/message/${email.ID}`);
  const { Text } = (await res.json()) as { Text: string };
  return Text.match(/https?:\/\/\S+/)![0]!;
}

export async function notificationKinds(memberId: string): Promise<string[]> {
  const rows =
    await db`select kind from public.notifications where member_id = ${memberId} order by created_at`;
  return rows.map((r) => r.kind as string);
}

export const ADMIN_URL = process.env.ADMIN_URL ?? "http://localhost:3000";

export async function signInToAdmin(
  page: Page,
  email = "test.admin@example.test",
  password?: string,
) {
  await page.goto(`${ADMIN_URL}/login`);
  const sentAfter = new Date();
  await logIn(page, "Email", email, password);
  await enterCode(page, await nextCode(email, sentAfter));
  await expect(
    page.getByRole("heading", { name: /^(Admin dashboard|Good (morning|afternoon|evening), .+)$/ }),
  ).toBeVisible();
}

/** Opens one Applicant's application from the verification queue, as a signed-in Administrator. */
export async function openApplication(page: Page, username: string) {
  await page.goto(`${ADMIN_URL}/verification`);
  await page.getByRole("link", { name: `@${username} ·` }).click();
  await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
}

export async function setApplicationCap(cap: number | null) {
  await db`update public.platform_settings set value = ${db.json(cap as never)} where key = 'daily_application_cap'`;
}

export async function signUpsToday(): Promise<number> {
  const [row] = await db`select private.sign_ups_today() as count`;
  return Number(row!.count);
}

export async function addProfile(memberId: string, fullName: string) {
  await db`insert into public.profiles (member_id, full_name) values (${memberId}, ${fullName})`;
}

/** Puts a member's profile in a district, by its English name, and gives them a profession. */
export async function placeIn(memberId: string, district: string, profession: string) {
  await db`update public.profiles p set district_id = d.id, region_id = d.region_id, profession = ${profession}
    from public.districts d where p.member_id = ${memberId} and d.name_en = ${district}`;
}

export async function connect(a: string, b: string) {
  const [first, second] = [a, b].sort();
  await db`insert into public.connections (member_a, member_b) values (${first!}, ${second!})`;
}

export async function addSynonym(variant: string, skill: string) {
  await db`insert into public.skills (name) values (${skill}) on conflict (name) do nothing`;
  await db`insert into public.skill_synonyms (from_name, skill_id)
    select ${variant}, id from public.skills where name = ${skill}
    on conflict (from_name) do nothing`;
}

export async function setSkills(memberId: string, skills: string[]) {
  const [row] = await db`select private.set_skills(${memberId}, ${skills}::text[]) as result`;
  expect(row!.result).toBe("ok");
}

export async function hideProfile(memberId: string) {
  await db`update public.profiles set hidden_from_directory = true where member_id = ${memberId}`;
}

export async function block(blocker: string, blocked: string) {
  await db`insert into public.blocks (blocker_id, blocked_id) values (${blocker}, ${blocked})`;
}

export async function startThread(a: string, b: string, firstMessageFrom: string, body: string) {
  const [first, second] = [a, b].sort();
  const [thread] = await db`insert into public.message_threads (member_a, member_b)
    values (${first!}, ${second!}) returning id`;
  await db`insert into public.messages (thread_id, sender_id, body)
    values (${thread!.id}, ${firstMessageFrom}, ${body})`;
  return thread!.id as string;
}

export async function fileThreadReport(reporter: string, thread: string, subject: string) {
  const [report] =
    await db`insert into public.reports (reporter_id, target_type, target_id, subject_id, reason, note)
    values (${reporter}, 'thread', ${thread}, ${subject}, 'asked_for_money', 'Wants a fee first')
    returning id, reference_no`;
  await db`update public.message_threads set status = 'reported', reported_at = now() where id = ${thread}`;
  return { id: report!.id as string, reference: report!.reference_no as string };
}

export async function giveSession(memberId: string) {
  await db`insert into auth.sessions (id, user_id) values (gen_random_uuid(), ${memberId})`;
}

/** The last phone sign-in code the local test sender kept for this number (R29). */
export async function nextSmsCode(phone: string): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const [row] = await db`
          select body from private.test_sms
          where phone = ${phone} and created_at > now() - interval '1 minute'
          order by created_at desc limit 1`;
        code = (row?.body as string | undefined)?.match(/\b\d{6}\b/)?.[0];
        return Boolean(code);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return code!;
}

export async function memberIdByPhone(phone: string): Promise<string | undefined> {
  const [row] = await db`select member_id from public.member_private where phone = ${phone}`;
  return row?.member_id as string | undefined;
}

export async function memberState(memberId: string) {
  const [row] = await db`select m.status,
      (select count(*)::int from auth.sessions s where s.user_id = m.id) as sessions
    from public.members m where m.id = ${memberId}`;
  return row as unknown as { status: string; sessions: number };
}

export async function reportStatus(reportId: string) {
  const [row] = await db`select status from public.reports where id = ${reportId}`;
  return row!.status as string;
}

export async function addAuditEntry(
  action: string,
  before: object,
  after: object,
  targetType = "e2e",
) {
  await db`insert into private.audit_log (action, target_type, before, after)
    values (${action}, ${targetType}, ${db.json(before as never)}, ${db.json(after as never)})`;
}

export async function requestConnection(from: string, to: string, note: string) {
  await db`insert into public.connection_requests (requester_id, receiver_id, note)
    values (${from}, ${to}, ${note})`;
}

export async function signInEmail(memberId: string) {
  const [row] = await db`select email from auth.users where id = ${memberId}`;
  return row!.email as string;
}

export async function profileCount(memberId: string) {
  const [row] =
    await db`select count(*)::int as n from public.profiles where member_id = ${memberId}`;
  return row!.n as number;
}

/** Moves approved email recoveries past their 48 hours and applies them, as the scheduled job does. */
export async function applyDueRecoveries() {
  await db`update public.email_recoveries set takes_effect_at = now() - interval '1 minute'
    where status = 'approved'`;
  const [row] = await db`select private.apply_due_email_recoveries() as applied`;
  return Number(row!.applied);
}

/** Records a duplicate ID attempt for a member and runs the security check, as the 5-minute job does. */
export async function raiseDuplicateIdAlert(memberId: string) {
  await db`insert into private.audit_log (actor_member_id, action, target_type, target_id, after)
    values (${memberId}, 'registration.duplicate_id', 'members', ${memberId}, '{"id_type": "nida"}')`;
  await db`select private.check_security_alerts()`;
}

export async function verifyBusiness(memberId: string, name: string, licenceDays = 365) {
  const [business] =
    await db`insert into public.businesses (member_id, name, sector_id, size, level, status)
    select ${memberId}, ${name}, id, 'small', 2, 'approved' from public.sectors order by name_en limit 1
    returning id`;
  await db`insert into public.business_private (business_id, brela_no, tin, licence_no, licence_expires_on)
    values (${business!.id}, 'BRELA-E2E', '123-456-789', 'LIC-E2E', current_date + ${licenceDays}::int)`;
  await db`insert into public.verification_requests (member_id, level, status, business_id, decided_at)
    values (${memberId}, 2, 'approved', ${business!.id}, now())`;
}

export async function pendingBusiness(memberId: string, name: string) {
  await db`insert into public.businesses (member_id, name, sector_id, size, status)
    select ${memberId}, ${name}, id, 'small', 'pending' from public.sectors order by name_en limit 1`;
}

/** Makes a member an Opportunity Poster: a verified business at Level 3 (B02), as O01's tests need. */
export async function makePoster(memberId: string, businessName: string) {
  await verifyBusiness(memberId, businessName);
  await db`update public.businesses set level = 3 where member_id = ${memberId}`;
  await db`insert into public.verification_requests (member_id, level, status, business_id, decided_at)
    select ${memberId}, 3, 'approved', id, now() from public.businesses where member_id = ${memberId}`;
}

/** The status of an opportunity found by its title, and whether staff posted it. */
export async function opportunityByTitle(title: string) {
  const [row] = await db`select status, poster_staff_id is not null as by_staff
    from public.opportunities where title = ${title}`;
  return row as { status: string; by_staff: boolean } | undefined;
}

/**
 * A new Administrator account for one test. Sign-in codes are limited per account per hour, so tests
 * that sign in to the admin app often should not all share the seeded Test Administrator.
 */
export async function createStaff(name: string): Promise<string> {
  const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@example.test`;
  const user = await fetch(`${LOCAL_SUPABASE.url}/auth/v1/admin/users`, {
    method: "POST",
    headers: {
      apikey: LOCAL_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${LOCAL_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email, password: TEST_PASSWORD, email_confirm: true }),
  }).then((r) => r.json());
  await db`insert into public.staff (id, full_name, role) values (${user.id}, ${name}, 'admin')`;
  return email;
}

/** A published, open post by a member, as if it had passed review (O02 browsing tests). */
export async function publishOpportunity(posterId: string, title: string, skills: string[] = []) {
  const [row] = await db`insert into public.opportunities
      (poster_member_id, type, title, role, employment_type, remote, sector_id, description, closing_at,
       no_fee_declared, status, published_at)
    select ${posterId}, 'job', ${title}, 'Accountant', 'full_time', true, id,
           ${"Keep the books for a growing trading business, prepare monthly reports and work with the tax office."},
           current_date + 30, true, 'published', now()
    from public.sectors order by name_en limit 1
    returning id`;
  for (const name of skills) {
    await db`insert into public.skills (name) values (${name}) on conflict (name) do nothing`;
    await db`insert into public.opportunity_skills (opportunity_id, skill_id)
      select ${row!.id}, id from public.skills where name = ${name}`;
  }
  return row!.id as string;
}

/** Hides a post as a report does while staff review it. */
export async function hideOpportunity(id: string) {
  await db`update public.opportunities set status = 'hidden' where id = ${id}`;
}

/** A post's tender fields, read straight from the database (O04 tests). */
export async function tenderOf(title: string) {
  const [row] =
    await db`select d.issuing_org, d.reference_no, d.closing_time::text, d.required_documents
    from public.tender_details d join public.opportunities o on o.id = d.opportunity_id
    where o.title = ${title}`;
  return row as
    | {
        issuing_org: string;
        reference_no: string;
        closing_time: string;
        required_documents: string[];
      }
    | undefined;
}

/** A published idea with confidential details, as if it had passed moderation (D03). */
export async function publishIdea(ownerId: string, title: string, details: string) {
  const [row] = await db`insert into public.ideas
      (owner_id, title, problem, sector_id, stage, seeking, show_owner, status, submitted_at, published_at)
    select ${ownerId}, ${title}, ${"Traders lose a large share of their stock because they cannot keep it fresh."},
           id, 'prototype', 'partner', true, 'published', now(), now()
    from public.sectors order by name_en limit 1
    returning id`;
  await db`insert into public.idea_details (idea_id, description) values (${row!.id}, ${details})`;
  return row!.id as string;
}

/** A published in-person training with a set number of seats, as if it had passed review (D03). */
export async function publishTraining(posterId: string, title: string, seats: number) {
  const [row] = await db`insert into public.trainings
      (poster_member_id, title, provider, format, venue, seats, status, submitted_at, published_at)
    values (${posterId}, ${title}, 'Mwanza Business Centre', 'in_person', 'Mkuyuni church hall',
            ${seats}, 'published', now(), now())
    returning id`;
  return row!.id as string;
}

/** Two members past an idea's NDA, the start a milestone plan needs (D03). */
export async function ideaPartners(ownerId: string, partnerId: string, title: string) {
  const ideaId = await publishIdea(
    ownerId,
    title,
    `Details of ${title}, shared under the NDA only.`,
  );
  await db`insert into public.idea_access_requests (idea_id, requester_id, role, status, decided_at)
    values (${ideaId}, ${partnerId}, 'partner', 'nda_accepted', now())`;
  return ideaId;
}

export async function setPhone(memberId: string, phone: string) {
  await db`update public.member_private set phone = ${phone} where member_id = ${memberId}`;
}

/** O13: runs the daily job alerts now, as the scheduler would. */
export async function runJobAlerts(): Promise<number> {
  const [row] = await db`select private.queue_job_alerts() as n`;
  return row!.n as number;
}

/** Changes a published post's type, for tests that need something other than a job. */
export async function retypeOpportunity(
  id: string,
  type: "partnership" | "collaboration" | "investment",
) {
  await db`update public.opportunities set type = ${type}, employment_type = null where id = ${id}`;
}

/** R24: how many threads the member has a read mark on. */
export async function threadReadsOf(memberId: string): Promise<number> {
  const [row] =
    await db`select count(*)::int as n from public.thread_reads where member_id = ${memberId}`;
  return row!.n as number;
}

/** The id of a member by username, for seed members such as test_applicant. */
export async function memberIdOf(username: string): Promise<string> {
  const [row] = await db`select id from public.members where username = ${username}`;
  return row!.id as string;
}

/**
 * A verified session for someone with a sign-in but no member account yet, as after Continue with Google (R26):
 * the session is marked verified the way the provider marks it, then put in the browser before the app loads.
 */
/** Where supabase-js keeps the session in the browser for the local project (127.0.0.1). */
const SUPABASE_SESSION_KEY = "sb-127-auth-token";

export async function newSignInWithoutAccount(page: Page, email: string) {
  await fetch(`${LOCAL_SUPABASE.url}/auth/v1/admin/users`, {
    method: "POST",
    headers: serviceHeaders,
    body: JSON.stringify({ email, password: TEST_PASSWORD, email_confirm: true }),
  });
  const auth = { apikey: LOCAL_SUPABASE.anonKey, "Content-Type": "application/json" };
  const first = await fetch(`${LOCAL_SUPABASE.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ email, password: TEST_PASSWORD }),
  }).then((r) => r.json());
  const claims = JSON.parse(Buffer.from(first.access_token.split(".")[1], "base64url").toString());
  await db`insert into private.mfa_sessions (session_id, user_id) values (${claims.session_id}, ${claims.sub})`;
  const session = await fetch(`${LOCAL_SUPABASE.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: auth,
    body: JSON.stringify({ refresh_token: first.refresh_token }),
  }).then((r) => r.json());
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key!, value!),
    [SUPABASE_SESSION_KEY, JSON.stringify(session)],
  );
  return claims.sub as string;
}

/** O18: a shortlisted response, and earlier revealed ratings of a member from other confirmed work. */
export async function shortlistResponse(opportunityId: string, memberId: string) {
  await db`insert into public.responses (opportunity_id, member_id, kind, status)
    values (${opportunityId}, ${memberId}, 'application', 'shortlisted')`;
}

export async function pastRatings(rateeId: string, raterIds: string[], opportunityId: string) {
  for (const rater of raterIds) {
    const [e] = await db`insert into public.engagements
        (opportunity_id, poster_member_id, worker_member_id, confirmed_at, rating_closes_at)
      values (${opportunityId}, ${rater}, ${rateeId}, now() - interval '20 days', now() - interval '6 days')
      returning id`;
    await db`insert into public.ratings
        (engagement_id, rater_id, ratee_id, on_time, quality, communication, honesty, again, comment, revealed_at)
      values (${e!.id}, ${rater}, ${rateeId}, 5, 5, 4, 5, true, 'Good work, on time.', now())`;
  }
}

/** O16: a post as a full draft, ready for the last posting step. */
export async function draftOpportunity(posterId: string, title: string) {
  const [row] = await db`insert into public.opportunities
      (poster_member_id, type, title, role, employment_type, remote, sector_id, description, closing_at, status)
    select ${posterId}, 'job', ${title}, 'Accountant', 'full_time', true, id,
           ${"Keep the books for a growing trading business, prepare monthly reports and work with the tax office."},
           current_date + 30, 'draft'
    from public.sectors order by name_en limit 1
    returning id`;
  return row!.id as string;
}

export async function approveOpportunity(id: string) {
  await db`update public.opportunities set status = 'published', published_at = now(), no_fee_declared = true
    where id = ${id}`;
}

/** O16: staff ask a member for a picked post, as A18 will (D07). */
export async function askPick(opportunityId: string, memberId: string, why: string) {
  const [staff] = await db`select id from public.staff order by created_at limit 1`;
  await db`insert into public.picks (request_id, member_id, picked_by, why, rank)
    select r.id, ${memberId}, ${staff!.id}, ${why}, 1 from public.pick_requests r where r.opportunity_id = ${opportunityId}`;
  await db`update public.pick_requests set status = 'asking' where opportunity_id = ${opportunityId}`;
}

export async function sendPickList(opportunityId: string) {
  await db`update public.pick_requests set status = 'sent', sent_at = now() where opportunity_id = ${opportunityId}`;
}

/** D07: an approved post whose poster asked Kingdom Connect to pick. */
export async function pickedPost(posterId: string, title: string, wanted = 5) {
  const id = await draftOpportunity(posterId, title);
  await db`update public.opportunities set find_mode = 'pick' where id = ${id}`;
  await db`insert into public.pick_requests (opportunity_id, wanted) values (${id}, ${wanted})`;
  await approveOpportunity(id);
  return id;
}

export async function answerPick(opportunityId: string, memberId: string, yes: boolean) {
  await db`update public.picks p set status = ${yes ? "agreed" : "declined"}, answered_at = now()
    from public.pick_requests r
    where r.id = p.request_id and r.opportunity_id = ${opportunityId} and p.member_id = ${memberId}`;
}

export async function pickRequestStatus(opportunityId: string) {
  const [row] =
    await db`select status from public.pick_requests where opportunity_id = ${opportunityId}`;
  return row?.status as string | undefined;
}

/** A listing waiting in the public listings queue, as the daily import saves it (O19). */
export async function addPublicListing(source: string, listing: Record<string, unknown>) {
  const [row] =
    await db`select private.save_public_listing(${source}, ${db.json(listing as never)}) as id`;
  return row!.id as string;
}

/** Approves a waiting public listing as the staff member with this email, as the review queue does (O20). */
export async function approvePublicListing(
  id: string,
  staffEmail: string,
  region: string,
  sector: string,
) {
  return db.begin(async (sql) => {
    const [staff] = await sql`select id from auth.users where email = ${staffEmail}`;
    await sql`select set_config('request.jwt.claims', ${JSON.stringify({
      sub: staff!.id,
      role: "authenticated",
      otp_verified: true,
    })}, true)`;
    await sql`set local role authenticated`;
    const [row] = await sql`
      select result, opportunity_id from public.approve_public_listing(${id},
        (select id from public.regions where name_en = ${region}), null, false,
        (select id from public.sectors where name_en = ${sector}))`;
    return row as unknown as { result: string; opportunity_id: string | null };
  });
}

export async function publicListingStatus(id: string) {
  const [row] = await db`select status from public.public_listings where id = ${id}`;
  return row?.status as string | undefined;
}

/** O27: approves a waiting scholarship listing as staff, with its details (OPP-10). */
export async function approveScholarshipListing(
  id: string,
  staffEmail: string,
  details: {
    provider: string;
    level: string;
    field: string;
    country: string;
    who: string;
    pays: string;
  },
) {
  return db.begin(async (sql) => {
    const [staff] = await sql`select id from auth.users where email = ${staffEmail}`;
    await sql`select set_config('request.jwt.claims', ${JSON.stringify({
      sub: staff!.id,
      role: "authenticated",
      otp_verified: true,
    })}, true)`;
    await sql`set local role authenticated`;
    const [row] = await sql`
      select result, opportunity_id from public.approve_scholarship_listing(${id}, ${details.provider},
        ${details.level}, (select id from public.fields_of_study where name_en = ${details.field}), 'abroad',
        ${details.country}, ${details.pays}, ${details.who}, null, false)`;
    return row as unknown as { result: string; opportunity_id: string | null };
  });
}
