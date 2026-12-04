"use client";

import { formatDate, type Strings } from "@kingdom-connect/shared";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import type {
  AdminPost,
  AdminPostResponse,
  AdminPostResponsesApi,
  ResponseStatus,
} from "@/lib/admin-post-responses";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";
import { ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const statusText = (t: Strings, status: ResponseStatus) =>
  ({
    new: t.respStatusNew,
    shortlisted: t.respStatusShortlisted,
    declined: t.respStatusDeclined,
    withdrawn: t.respStatusWithdrawn,
    hired: t.respStatusHired,
  })[status];

const statusTone: Record<ResponseStatus, string> = {
  new: "bg-blue-soft text-primary",
  shortlisted: "bg-warn-soft text-warn-text",
  declined: "bg-surface-2 text-ink-2",
  withdrawn: "bg-surface-2 text-ink-2",
  hired: "bg-good-soft text-good-text",
};

function ResponseCard({
  response,
  api,
  onChanged,
}: {
  response: AdminPostResponse;
  api: AdminPostResponsesApi;
  onChanged: () => void;
}) {
  const { t, language } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const r = response;

  const act = async (run: () => Promise<boolean>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setProblem(null);
    const ok = await run().catch(() => false);
    setBusy(false);
    if (ok) onChanged();
    else setProblem(t.respFailed);
  };

  const openFile = async () => {
    const link = r.attachmentPath ? await api.fileLink(r.attachmentPath).catch(() => null) : null;
    if (link) window.open(link, "_blank", "noopener");
    else setProblem(t.respFileFailed);
  };

  const open = r.status === "new" || r.status === "shortlisted";
  return (
    <li className="flex flex-col gap-3 rounded-[22px] border bg-card px-6 py-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold text-foreground">{r.name}</span>
          <span className="text-sm text-ink-2">
            {[r.username ? `@${r.username}` : null, r.summary || null].filter(Boolean).join(" · ")}
          </span>
        </div>
        <span
          className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", statusTone[r.status])}
        >
          {statusText(t, r.status)}
        </span>
      </div>
      <p className="text-sm text-ink-2">
        {r.kind === "application" ? t.respKindApplication : t.respKindInterest} ·{" "}
        {t.respSentOn(formatDate(r.sentAt, language))}
      </p>
      {r.note ? <p className="text-[15px] whitespace-pre-line text-foreground">{r.note}</p> : null}
      <div className="flex flex-wrap gap-2">
        {r.threadId ? (
          <Link href={`/messages/${r.threadId}`} className={buttonVariants({ variant: "outline" })}>
            {t.aprMessage}
          </Link>
        ) : null}
        {r.attachmentPath ? (
          <button
            type="button"
            onClick={openFile}
            className={buttonVariants({ variant: "outline" })}
          >
            {t.respOpenFile}
          </button>
        ) : null}
        {r.status === "new" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => api.setStatus(r.id, "shortlisted"))}
            className={buttonVariants({ variant: "outline" })}
          >
            {t.respShortlist}
          </button>
        ) : null}
        {r.status === "shortlisted" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => api.markHired(r.id), t.aprHiredConfirm(r.name))}
            className={buttonVariants()}
          >
            {t.respMarkHired}
          </button>
        ) : null}
        {open ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => act(() => api.setStatus(r.id, "declined"), t.respDeclineConfirm)}
            className={buttonVariants({ variant: "outline" })}
          >
            {t.respDecline}
          </button>
        ) : null}
      </div>
      {problem ? (
        <p role="alert" className="text-sm text-bad-text">
          {problem}
        </p>
      ) : null}
    </li>
  );
}

/** A23: the responses to an admin post. Every Administrator reads and decides them (O29, #412). */
export function AdminPostResponses({ id, api }: { id: string; api: AdminPostResponsesApi }) {
  const { t, language } = useLanguage();
  const [post, setPost] = useState<AdminPost | null | undefined>(undefined);
  const [responses, setResponses] = useState<AdminPostResponse[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    Promise.all([api.post(id), api.responses(id, language)])
      .then(([found, list]) => {
        setPost(found);
        setResponses(list);
      })
      .catch(() => setFailed(true));
  }, [api, id, language]);
  useEffect(load, [load]);

  const back = (
    <Link
      href="/opportunities"
      className="flex items-center gap-1.5 self-start text-[15px] font-semibold text-primary underline"
    >
      <ChevronLeft size={16} aria-hidden />
      {t.aprBack}
    </Link>
  );

  const retry = () => {
    setFailed(false);
    load();
  };

  if (failed) return <ErrorState message={t.respLoadFailed} onRetry={retry} />;
  if (post === undefined || responses === null) return <LoadingRows />;
  if (post === null)
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState title={t.aprNotAdminPost} message={t.aprNotAdminPostHint} />
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      {back}
      <ScreenTitle eyebrow={t.aprTitle} subtitle={t.aprIntro}>
        {post.title}
      </ScreenTitle>
      {responses.length === 0 ? (
        <EmptyState title={t.respForPostEmpty} message={t.aprEmptyHint} />
      ) : (
        <ul className="flex flex-col gap-3">
          {responses.map((r) => (
            <ResponseCard key={r.id} response={r} api={api} onChanged={load} />
          ))}
        </ul>
      )}
    </div>
  );
}
