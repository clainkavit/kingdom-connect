"use client";

import { formatShortDate, isOverdue } from "@kingdom-connect/shared";
import { ChevronRight, Clock, MessageSquare, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ageText } from "@/lib/age";
import { useLanguage } from "@/lib/language";
import type { QueueItem, VerificationApi } from "@/lib/verification";
import { EmptyState, ErrorState, LoadingRows } from "./states";

function Tag({ tone, children }: { tone: "type" | "warn" | "bad"; children: React.ReactNode }) {
  const colours = {
    type: "bg-blue-soft text-primary",
    warn: "bg-warn-soft text-warn-text",
    bad: "bg-bad-soft text-bad-text",
  }[tone];
  return (
    <span
      className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${colours}`}
    >
      {children}
    </span>
  );
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export function VerificationQueue({
  api,
  now = () => new Date(),
}: {
  api: VerificationApi;
  now?: () => Date;
}) {
  const { t, language } = useLanguage();
  const filterName = useId();
  const [items, setItems] = useState<QueueItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [kind, setKind] = useState<QueueItem["kind"] | "all">("all");

  useEffect(() => {
    let live = true;
    api.queue().then(
      (loaded) => live && setItems(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, attempt]);

  const retry = () => {
    setFailed(false);
    setItems(null);
    setAttempt((a) => a + 1);
  };

  const at = now();
  const overdue = items?.filter((i) => isOverdue(i.submittedAt, at)).length ?? 0;
  const shown = items?.filter((i) => kind === "all" || i.kind === kind) ?? [];
  const filters: [QueueItem["kind"] | "all", string][] = [
    ["all", t.queueAll],
    ["member", t.queueFilterMembers],
    ["business", t.queueTypeBusiness],
    ["poster", t.queueTypePoster],
    ["renewal", t.queueTypeRenewal],
  ];

  return (
    <>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 shadow-card sm:p-5">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="text-2xl font-bold text-primary sm:text-3xl">{t.adminNavVerification}</h1>
          {items && items.length > 0 ? (
            <p className="text-sm text-ink-2">
              {t.queueSubtitle(items.length, ageText(t, items[0]!.submittedAt, at))}
            </p>
          ) : null}
        </div>
        <Link
          href="/recoveries"
          className="flex min-h-12 items-center gap-2 rounded-lg border border-line-2 px-3 text-sm font-semibold text-primary hover:bg-blue-soft"
        >
          <MessageSquare size={15} aria-hidden />
          {t.queueRecoveriesLink}
        </Link>
      </header>
      {failed ? (
        <ErrorState message={t.queueLoadFailed} onRetry={retry} />
      ) : !items ? (
        <LoadingRows />
      ) : items.length === 0 ? (
        <EmptyState title={t.queueEmptyTitle} message={t.queueEmptyMessage} />
      ) : (
        <div className="flex flex-col gap-4">
          {overdue > 0 ? (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-[18px] bg-warn-soft px-5 py-3.5 text-[15px] font-medium text-warn-text"
            >
              <Clock size={17} aria-hidden />
              {t.queueOverdueBanner(overdue)}
            </div>
          ) : null}
          <div className="admin-list-toolbar rounded-xl border bg-card p-3 shadow-card">
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">{t.queueShow}</legend>
              <div className="flex flex-wrap gap-2">
                {filters.map(([value, label]) => {
                  const count =
                    value === "all"
                      ? items.length
                      : items.filter((item) => item.kind === value).length;
                  return (
                    <label key={value} className="relative inline-flex cursor-pointer">
                      <input
                        type="radio"
                        name={filterName}
                        checked={kind === value}
                        onChange={() => setKind(value)}
                        className="peer sr-only"
                      />
                      <span className="flex min-h-12 items-center rounded-lg border border-line-2 px-3 text-sm font-semibold hover:bg-surface-2 peer-checked:hover:bg-primary peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                        {label} &middot; {count}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </div>
          {shown.length === 0 ? (
            <EmptyState
              title={t.queueEmptyTitle}
              message={filters.find(([value]) => value === kind)?.[1] ?? t.queueAll}
            />
          ) : (
            <div className="rounded-xl border bg-card shadow-card">
              <ul className="flex flex-col divide-y">
                {shown.map((item) => {
                  const name =
                    (item.kind === "member" ? item.fullName : item.businessName) || item.username;
                  const type =
                    item.kind === "renewal"
                      ? t.queueTypeRenewal
                      : item.kind === "poster"
                        ? t.queueTypePoster
                        : item.kind === "business"
                          ? t.queueTypeBusiness
                          : t.queueTypeMember;
                  return (
                    <li key={item.id}>
                      <Link
                        href={
                          item.kind === "member"
                            ? `/verification/${item.id}`
                            : `/verification/business/${item.id}`
                        }
                        className="grid min-h-[80px] grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-4 py-4 hover:bg-surface-2 focus-visible:outline-offset-[-3px] min-[1100px]:grid-cols-[auto_minmax(0,1fr)_minmax(0,14rem)_auto] min-[1100px]:items-center"
                      >
                        <span
                          aria-hidden
                          className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-[15px] font-bold text-ink-2"
                        >
                          {initialsOf(name)}
                        </span>
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="break-words text-[16px] font-bold text-foreground">
                            {name}
                          </span>
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs text-ink-2 [overflow-wrap:anywhere]">
                              {`@${item.username} \u00b7`}
                            </span>
                            <Tag tone="type">{type}</Tag>
                            {isOverdue(item.submittedAt, at) ? (
                              <Tag tone="warn">
                                <Clock size={12} aria-hidden />
                                {t.queueOverdue}
                              </Tag>
                            ) : null}
                            {item.suspectedDuplicate ? (
                              <Tag tone="bad">
                                <TriangleAlert size={12} aria-hidden />
                                {t.suspectedDuplicate}
                              </Tag>
                            ) : null}
                          </span>
                        </span>
                        <span className="col-start-2 text-xs leading-relaxed text-ink-2 min-[1100px]:col-start-3">
                          {t.queueSubmitted(
                            formatShortDate(item.submittedAt, language),
                            ageText(t, item.submittedAt, at),
                          )}
                        </span>
                        <span
                          aria-hidden
                          className="col-start-3 row-start-1 flex items-center gap-1 self-center text-sm font-semibold text-primary min-[1100px]:col-start-4"
                        >
                          <span className="hidden sm:inline">{t.queueOpen}</span>
                          <ChevronRight size={18} />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </>
  );
}
