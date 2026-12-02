"use client";

import { formatDate, type Strings } from "@kingdom-connect/shared";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import {
  PAGE_SIZE,
  type ChangeResult,
  type Contact,
  type MemberDetail,
  type MemberPage,
  type MembersApi,
  type StatusFilter,
  type SuspendAction,
} from "@/lib/members";
import { cn } from "@/lib/utils";
import { Card, Notice, Row } from "./cards";
import { Field, Select } from "./field";
import { ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const FILTERS: (StatusFilter | "all")[] = ["all", "verified", "waiting", "rejected", "suspended"];

const filterLabel = (t: Strings, f: StatusFilter | "all") =>
  ({
    all: t.membersFilterAll,
    verified: t.membersFilterVerified,
    waiting: t.membersFilterWaiting,
    rejected: t.membersFilterRejected,
    suspended: t.membersFilterSuspended,
  })[f];

const who = (p: { name: string; username: string }) =>
  p.name ? `${p.name} · @${p.username}` : `@${p.username}`;

/** A09: search any member, 20 a page, newest first (R32). */
export function MembersList({ api }: { api: MembersApi }) {
  const { t, language } = useLanguage();
  const [query, setQuery] = useState("");
  const [typed, setTyped] = useState("");
  const [filter, setFilter] = useState<StatusFilter | "all">("all");
  const [page, setPage] = useState(0);
  const [state, setState] = useState<"loading" | "failed" | MemberPage>("loading");

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(typed);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [typed]);

  const load = useCallback(() => {
    setState("loading");
    api
      .search(query, filter === "all" ? null : filter, page)
      .then(setState)
      .catch(() => setState("failed"));
  }, [api, query, filter, page]);
  useEffect(load, [load]);

  const pages = state !== "loading" && state !== "failed" ? Math.ceil(state.total / PAGE_SIZE) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field id="member-search" label={t.membersSearchLabel} value={typed} onChange={setTyped} />
        <Select
          id="member-status"
          label={t.membersFilterLabel}
          value={filter}
          onChange={(v) => {
            setFilter(v as StatusFilter | "all");
            setPage(0);
          }}
          options={FILTERS.map((f) => ({ value: f, label: filterLabel(t, f) }))}
        />
      </div>
      {state === "failed" ? (
        <ErrorState message={t.decideFailed} onRetry={load} />
      ) : state === "loading" ? (
        <LoadingRows />
      ) : state.rows.length === 0 ? (
        <EmptyState title={t.membersNoneTitle} message={t.membersNoneMessage} />
      ) : (
        <>
          <p className="text-sm text-ink-2">{t.membersCount(state.total)}</p>
          <ul className="flex flex-col gap-2">
            {state.rows.map((m) => (
              <li key={m.memberId}>
                <Link
                  href={`/members/${m.memberId}`}
                  className="flex flex-col gap-1 rounded-[18px] border bg-card px-5 py-4 shadow-card hover:border-primary"
                >
                  <span className="font-semibold text-foreground">{who(m)}</span>
                  <span className="text-sm text-ink-2">
                    {[
                      t.memberStatus(m.status),
                      t.memberLevel(m.level),
                      (language === "sw" ? m.regionSw : m.regionEn) ?? null,
                      `${t.membersJoined} ${formatDate(m.joinedAt, language)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
                className={buttonVariants({ variant: "outline" })}
              >
                {t.membersPrevious}
              </button>
              <span className="text-sm text-ink-2">{t.membersPage(page + 1, pages)}</span>
              <button
                type="button"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
                className={buttonVariants({ variant: "outline" })}
              >
                {t.membersNext}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** A09 and A10 together on `/members`: Members first, Investors as the second tab. */
export function MembersTabs({
  members,
  investors,
}: {
  members: React.ReactNode;
  investors: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<"members" | "investors">("members");
  const tabs = [
    { key: "members" as const, label: t.membersTabMembers },
    { key: "investors" as const, label: t.membersTabInvestors },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={t.adminNavMembers} className="flex gap-2">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={cn(
              "min-h-[44px] rounded-full border px-5 text-sm font-semibold text-foreground",
              tab === item.key && "border-primary bg-blue-soft text-primary",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === "members" ? members : investors}
    </div>
  );
}

function ContactCard({ memberId, api }: { memberId: string; api: MembersApi }) {
  const { t } = useLanguage();
  const [contact, setContact] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const show = async () => {
    setBusy(true);
    const found = await api.contact(memberId).catch(() => undefined);
    setBusy(false);
    if (found) setContact(found);
    else setProblem(t.decideFailed);
  };
  return (
    <Card title={t.memberContactTitle}>
      {contact ? (
        <dl className="flex flex-col gap-2">
          <Row label={t.memberPhone} value={contact.phone ?? t.memberNoContact} />
          <Row label={t.memberEmail} value={contact.email ?? t.memberNoContact} />
        </dl>
      ) : (
        <>
          <p className="text-sm text-ink-2">{t.memberContactHint}</p>
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={show}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.memberShowContact}
            </button>
          </div>
        </>
      )}
      <Notice tone="bad" text={problem} />
    </Card>
  );
}

type Change = SuspendAction | "lift_posting_pause" | "reinstate_account";

function ChangeCard({
  member,
  api,
  onDone,
}: {
  member: MemberDetail;
  api: MembersApi;
  onDone: () => void;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState<Change | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  const choices: { key: Change; label: string }[] = [];
  if (member.status === "approved") {
    if (!member.postingPaused)
      choices.push({ key: "suspend_posting", label: t.actionSuspendPosting });
    choices.push({ key: "suspend_account", label: t.actionSuspendAccount });
  }
  if (member.postingPaused) choices.push({ key: "lift_posting_pause", label: t.liftPostingPause });
  if (member.status === "suspended")
    choices.push({ key: "reinstate_account", label: t.reinstateAccount });
  if (choices.length === 0) return null;

  const suspending = open === "suspend_posting" || open === "suspend_account";
  const problemText = (result: ChangeResult) =>
    ({
      note_required: t.staffNoteRequired,
      message_required: t.memberMessageRequired,
      not_approved: t.memberChangeNotApproved,
      already_paused: t.memberAlreadyPaused,
      not_paused: t.memberStateChanged,
      not_suspended: t.memberStateChanged,
      failed: t.decideFailed,
      ok: "",
    })[result];

  const confirm = async () => {
    if (!open) return;
    if (!note.trim()) return setNotice({ tone: "bad", text: t.staffNoteRequired });
    if (suspending && !message.trim())
      return setNotice({ tone: "bad", text: t.memberMessageRequired });
    setBusy(true);
    const result = await (
      open === "lift_posting_pause"
        ? api.liftPostingPause(member.memberId, note)
        : open === "reinstate_account"
          ? api.reinstate(member.memberId, note)
          : api.suspend(member.memberId, open, note, message)
    ).catch((): ChangeResult => "failed");
    setBusy(false);
    if (result === "ok") {
      setNotice({
        tone: "good",
        text:
          open === "lift_posting_pause"
            ? t.postingPauseLifted
            : open === "reinstate_account"
              ? t.accountReinstated
              : t.memberSuspendDone,
      });
      setOpen(null);
      setNote("");
      setMessage("");
      onDone();
    } else {
      setNotice({ tone: "bad", text: problemText(result) });
    }
  };

  return (
    <Card title={t.memberChangeTitle}>
      <div className="flex flex-wrap gap-2">
        {choices.map((c) => (
          <button
            key={c.key}
            type="button"
            aria-pressed={open === c.key}
            onClick={() => {
              setOpen(open === c.key ? null : c.key);
              setNotice(null);
            }}
            className={buttonVariants({ variant: open === c.key ? "default" : "outline" })}
          >
            {c.label}
          </button>
        ))}
      </div>
      {open ? (
        <>
          <Field
            id="member-change-note"
            label={suspending ? t.staffNoteLabel : t.liftNoteLabel}
            value={note}
            onChange={setNote}
            multiline
          />
          {suspending ? (
            <Field
              id="member-change-message"
              label={t.memberMessageLabel}
              value={message}
              onChange={setMessage}
              multiline
            />
          ) : null}
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={confirm}
              className={buttonVariants({ variant: "default" })}
            >
              {t.confirmDecision}
            </button>
          </div>
        </>
      ) : null}
      <Notice tone={notice?.tone ?? "good"} text={notice?.text ?? null} />
    </Card>
  );
}

/** A09: one member's account, history, reports and decisions; contact only on request (R32). */
export function MemberScreen({ memberId, api }: { memberId: string; api: MembersApi }) {
  const { t, language } = useLanguage();
  const [state, setState] = useState<"loading" | "failed" | "missing" | MemberDetail>("loading");
  const load = useCallback(() => {
    api
      .member(memberId)
      .then((m) => setState(m ?? "missing"))
      .catch(() => setState("failed"));
  }, [api, memberId]);
  useEffect(load, [load]);

  const day = (d: Date | null) => (d ? formatDate(d, language) : "–");
  const back = (
    <Link href="/members" className="text-sm font-semibold text-primary">
      {t.memberBack}
    </Link>
  );

  if (state === "loading") return <LoadingRows />;
  if (state === "failed") return <ErrorState message={t.decideFailed} onRetry={load} />;
  if (state === "missing")
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState title={t.memberNotFound} message="" />
      </div>
    );

  const m = state;
  const region = language === "sw" ? m.regionSw : m.regionEn;
  const district = language === "sw" ? m.districtSw : m.districtEn;

  return (
    <div className="flex flex-col gap-4">
      {back}
      <ScreenTitle>{m.name || `@${m.username}`}</ScreenTitle>
      <Card title={t.memberAccountTitle}>
        <dl className="flex flex-col gap-2">
          <Row label={t.memberUsername} value={`@${m.username}`} />
          <Row
            label={t.memberStatusLabel}
            value={[t.memberStatus(m.status), m.postingPaused ? t.statePostingPaused : null]
              .filter(Boolean)
              .join(" · ")}
          />
          <Row label={t.membersLevel} value={t.memberLevel(m.level)} />
          <Row label={t.memberPlace} value={[district, region].filter(Boolean).join(", ") || "–"} />
          <Row label={t.membersJoined} value={day(m.joinedAt)} />
        </dl>
      </Card>
      <ContactCard memberId={m.memberId} api={api} />
      <Card title={t.memberVerificationTitle}>
        {m.verifications.length === 0 ? (
          <p className="text-sm text-ink-2">{t.memberNoVerification}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {m.verifications.map((v) => (
              <li key={v.requestId} className="flex flex-col gap-1 text-sm">
                <span className="font-semibold text-foreground">
                  {t.memberVerificationLevel(v.level, v.business)} ·{" "}
                  {t.memberVerificationStatus(v.status)}
                </span>
                <span className="text-ink-2">
                  {[day(v.submittedAt), v.decidedAt ? day(v.decidedAt) : null]
                    .filter(Boolean)
                    .join(" → ")}
                  {v.reviewer ? ` · ${t.memberDecidedBy(v.reviewer)}` : ""}
                </span>
                {v.reason ? <span className="text-foreground">{v.reason}</span> : null}
                <Link
                  href={
                    v.business
                      ? `/verification/business/${v.requestId}`
                      : `/verification/${v.requestId}`
                  }
                  className="font-semibold text-primary"
                >
                  {t.memberOpenRecord}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t.memberReportsTitle}>
        {m.reports.length === 0 ? (
          <p className="text-sm text-ink-2">{t.memberNoReports}</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {m.reports.map((r) => (
              <li key={r.referenceNo} className="text-foreground">
                {r.referenceNo} · {reasonText(t, r.reason)} · {t.memberReportStatus(r.status)} ·{" "}
                <span className="text-ink-2">{day(r.reportedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title={t.memberActionsTitle}>
        {m.actions.length === 0 ? (
          <p className="text-sm text-ink-2">{t.memberNoActions}</p>
        ) : (
          <ul className="flex flex-col gap-3 text-sm">
            {m.actions.map((a, i) => (
              <li key={i} className="flex flex-col gap-1">
                <span className="font-semibold text-foreground">
                  {t.memberActionName(a.action)} · {day(a.at)} ·{" "}
                  {a.automatic ? t.memberAutomatic : a.staff}
                </span>
                <span className="text-foreground">{a.note}</span>
                {a.memberMessage ? <span className="text-ink-2">{a.memberMessage}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ChangeCard member={m} api={api} onDone={load} />
    </div>
  );
}

function reasonText(t: Strings, reason: string) {
  return (
    {
      asked_for_money: t.reasonAskedForMoney,
      fake_job_or_business: t.reasonFakeJobOrBusiness,
      harassment: t.reasonHarassment,
      impersonation: t.reasonImpersonation,
      spam: t.reasonSpam,
      other: t.reasonOther,
    }[reason] ?? reason
  );
}
