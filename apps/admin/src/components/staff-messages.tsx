"use client";

import { formatDate, type Strings } from "@kingdom-connect/shared";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { ResponseStatus } from "@/lib/admin-post-responses";
import { useLanguage } from "@/lib/language";
import {
  fileProblem,
  MAX_FILE_BYTES,
  MAX_MESSAGE_LENGTH,
  type SendResult,
  type StaffMessagesApi,
  type StaffThread,
  type StaffThreadSummary,
} from "@/lib/staff-messages";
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

/** A24: the shared staff inbox, newest first. Threads waiting for a reply are marked. */
export function StaffInbox({ api }: { api: StaffMessagesApi }) {
  const { t, language } = useLanguage();
  const [threads, setThreads] = useState<StaffThreadSummary[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    api
      .threads()
      .then(setThreads)
      .catch(() => setFailed(true));
  }, [api]);
  useEffect(load, [load]);

  const retry = () => {
    setFailed(false);
    load();
  };

  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle subtitle={t.smIntro}>{t.adminNavMessages}</ScreenTitle>
      {failed ? (
        <ErrorState message={t.messagesLoadFailed} onRetry={retry} />
      ) : threads === null ? (
        <LoadingRows />
      ) : threads.length === 0 ? (
        <EmptyState title={t.smEmptyTitle} message={t.smEmptyHint} />
      ) : (
        <ul className="divide-y rounded-xl border bg-card shadow-card">
          {threads.map((th) => (
            <li key={th.threadId}>
              <Link
                href={`/messages/${th.threadId}`}
                aria-label={th.unread ? `${th.memberName}, ${t.unread}` : th.memberName}
                className="flex min-h-16 flex-col gap-2 px-4 py-4 [overflow-wrap:anywhere] hover:bg-surface-2 focus-visible:outline-offset-[-3px] sm:px-5"
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={cn(
                      "text-foreground",
                      th.unread ? "font-extrabold" : "font-semibold",
                    )}
                  >
                    {th.memberName}
                    <span className="font-normal text-ink-2"> @{th.username}</span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-ink-2">
                    {formatDate(th.lastAt, language)}
                    {th.unread ? (
                      <span aria-hidden className="size-2.5 rounded-full bg-primary" />
                    ) : null}
                  </span>
                </span>
                <span className="text-sm text-ink-2">
                  {[
                    t.threadAbout(th.opportunityTitle),
                    th.responseStatus ? statusText(t, th.responseStatus) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span
                  className={cn(
                    "truncate text-sm",
                    th.unread ? "font-semibold text-foreground" : "text-ink-2",
                  )}
                >
                  {th.lastFromMember ? "" : `${t.kingdomConnectName}: `}
                  {th.lastDeleted ? t.messageDeleted : th.lastBody || t.attachmentPreview}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const sendProblem = (t: Strings, result: SendResult) =>
  ({
    ok: null,
    empty: t.writeMessage,
    too_long: t.messageTooLong(MAX_MESSAGE_LENGTH),
    closed: t.smClosed,
    contact_details: t.smContactDetails,
    not_found: t.threadNotFoundMessage,
    file_failed: t.sendMessageFailed,
    failed: t.sendMessageFailed,
  })[result];

/** A25: one staff thread. The member sees every staff message as Kingdom Connect. */
export function StaffThreadScreen({ id, api }: { id: string; api: StaffMessagesApi }) {
  const { t, language } = useLanguage();
  const [thread, setThread] = useState<StaffThread | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileInput, setFileInput] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .load(id)
      .then((found) => {
        setThread(found);
        if (found) api.markRead(id).catch(() => undefined);
      })
      .catch(() => setFailed(true));
  }, [api, id]);
  useEffect(load, [load]);
  useEffect(() => api.subscribe(id, load), [api, id, load]);

  const retry = () => {
    setFailed(false);
    load();
  };

  const back = (
    <Link
      href="/messages"
      className="flex items-center gap-1.5 self-start text-[15px] font-semibold text-primary underline"
    >
      <ChevronLeft size={16} aria-hidden />
      {t.smBack}
    </Link>
  );

  if (failed) return <ErrorState message={t.messagesLoadFailed} onRetry={retry} />;
  if (thread === undefined) return <LoadingRows />;
  if (thread === null)
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState title={t.threadNotFound} message={t.threadNotFoundMessage} />
      </div>
    );

  const pickFile = (picked: File | null) => {
    setProblem(null);
    if (picked) {
      const wrong = fileProblem(picked);
      if (wrong) {
        setFileInput((n) => n + 1);
        setFile(null);
        return setProblem(
          wrong === "too_large" ? t.fileTooLarge(MAX_FILE_BYTES / 1048576) : t.fileWrongType,
        );
      }
    }
    setFile(picked);
  };

  const send = async () => {
    if (!body.trim() && !file) return setProblem(t.writeMessage);
    setBusy(true);
    setProblem(null);
    const result = await api.send(id, body, file).catch((): SendResult => "failed");
    setBusy(false);
    if (result !== "ok") return setProblem(sendProblem(t, result));
    setBody("");
    setFile(null);
    setFileInput((n) => n + 1);
    load();
  };

  const openFile = async (path: string) => {
    const link = await api.fileLink(path).catch(() => null);
    if (link) window.open(link, "_blank", "noopener");
    else setProblem(t.respFileFailed);
  };

  return (
    <div className="flex flex-col gap-4">
      {back}
      <ScreenTitle
        eyebrow={t.threadAbout(thread.opportunityTitle)}
        subtitle={
          thread.responseStatus ? t.smResponseStatus(statusText(t, thread.responseStatus)) : null
        }
      >
        {thread.memberName}
        <span className="text-base font-semibold text-ink-2"> @{thread.username}</span>
      </ScreenTitle>
      <ol className="flex flex-col gap-3 rounded-xl border bg-surface-2 p-3 sm:p-5">
        {thread.messages.map((m) => (
          <li
            key={m.id}
            className={cn(
              "flex max-w-[min(88%,40rem)] flex-col gap-1 rounded-xl border px-3 py-3 [overflow-wrap:anywhere] sm:px-4",
              m.fromMember ? "self-start bg-card" : "self-end bg-blue-soft",
            )}
          >
            <span className="text-xs font-semibold text-ink-2">
              {m.fromMember
                ? thread.memberName
                : m.staffName
                  ? t.smSentBy(m.staffName)
                  : t.kingdomConnectName}
              {" · "}
              {formatDate(m.sentAt, language)}
            </span>
            {m.deleted ? (
              <span className="text-sm text-ink-2 italic">{t.messageDeleted}</span>
            ) : (
              <>
                {m.body ? (
                  <p className="text-[15px] whitespace-pre-line text-foreground">{m.body}</p>
                ) : null}
                {m.attachments.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openFile(a.path)}
                    className="self-start text-sm font-semibold text-primary underline"
                  >
                    {a.fileName}
                  </button>
                ))}
              </>
            )}
          </li>
        ))}
      </ol>
      {thread.canSend ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-card sm:p-5">
          <label htmlFor="staff-message" className="text-sm font-semibold text-foreground">
            {t.writeMessage}
          </label>
          <textarea
            id="staff-message"
            rows={3}
            maxLength={MAX_MESSAGE_LENGTH}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="rounded-lg border bg-background px-4 py-3 text-base text-foreground"
          />
          <label htmlFor="staff-file" className="text-sm font-semibold text-foreground">
            {t.attachFile}
          </label>
          <input
            key={fileInput}
            id="staff-file"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            className="max-w-full text-sm text-foreground"
          />
          <p className="text-sm text-ink-2">{t.smComposeHint}</p>
          <button
            type="button"
            disabled={busy}
            onClick={send}
            className={cn(buttonVariants(), "self-start")}
          >
            {t.sendMessage}
          </button>
        </div>
      ) : (
        <p className="rounded-[18px] border bg-surface-2 px-4 py-3 text-sm text-ink-2">
          {t.smClosed}
        </p>
      )}
      {problem ? (
        <p role="alert" className="text-sm text-bad-text">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
