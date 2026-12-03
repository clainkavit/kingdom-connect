"use client";

import { formatDate, type Strings } from "@kingdom-connect/shared";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import {
  PAGE_SIZE,
  type AdminOpportunitiesApi,
  type OpportunityPage,
  type OpportunityTab,
  type OpportunityType,
} from "@/lib/admin-opportunities";
import { useLanguage } from "@/lib/language";
import { cn } from "@/lib/utils";
import { Field } from "./field";
import { ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const typeText = (t: Strings, type: OpportunityType) =>
  ({
    job: t.typeJob,
    partnership: t.typePartnership,
    collaboration: t.typeCollaboration,
    investment: t.typeInvestment,
    tender: t.typeTender,
    scholarship: t.typeScholarship,
  })[type];

const statusTone: Record<string, string> = {
  live: "bg-good-soft text-good-text",
  waiting: "bg-warn-soft text-warn-text",
  hidden: "bg-bad-soft text-bad-text",
  removed: "bg-bad-soft text-bad-text",
  closed: "bg-surface-2 text-ink-2",
};

/** Tanzania date of a `yyyy-mm-dd` closing date, read at noon so no time zone moves the day. */
const closingDate = (day: string) => new Date(`${day}T12:00:00+03:00`);

function List({ api, tab }: { api: AdminOpportunitiesApi; tab: OpportunityTab }) {
  const { t, language } = useLanguage();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [state, setState] = useState<"loading" | "failed" | OpportunityPage>("loading");

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(typed);
      setPage(0);
    }, 350);
    return () => clearTimeout(timer);
  }, [typed]);

  const load = useCallback(() => {
    api
      .list(tab, query, page)
      .then(setState)
      .catch(() => setState("failed"));
  }, [api, tab, query, page]);
  useEffect(load, [load]);

  const pages = state !== "loading" && state !== "failed" ? Math.ceil(state.total / PAGE_SIZE) : 0;

  return (
    <div className="flex flex-col gap-4">
      <Field id="opportunity-search" label={t.aoSearch} value={typed} onChange={setTyped} />
      {state === "failed" ? (
        <ErrorState message={t.decideFailed} onRetry={load} />
      ) : state === "loading" ? (
        <LoadingRows />
      ) : state.rows.length === 0 ? (
        <EmptyState title={t.aoNoneTitle} message={t.aoNoneMessage} />
      ) : (
        <>
          <p className="text-sm text-ink-2">{t.aoCount(state.total)}</p>
          <ul className="flex flex-col gap-2">
            {state.rows.map((o) => (
              <li key={o.id}>
                <Link
                  href={
                    tab === "admin" ? `/opportunities/${o.id}/responses` : `/moderation/${o.id}`
                  }
                  className="flex flex-col gap-1.5 rounded-[18px] border bg-card px-5 py-4 shadow-card hover:border-primary"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-foreground">{o.title}</span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        statusTone[o.status],
                      )}
                    >
                      {t.aoStatus(o.status)}
                    </span>
                  </span>
                  <span className="text-sm text-ink-2">
                    {[
                      typeText(t, o.type),
                      o.poster,
                      `${t.aoPosted} ${formatDate(o.postedAt, language)}`,
                      o.closingOn
                        ? `${t.aoCloses} ${formatDate(closingDate(o.closingOn), language)}`
                        : null,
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
                {t.adminIdeasPrevious}
              </button>
              <span className="text-sm text-ink-2">{t.plPage(page + 1, pages)}</span>
              <button
                type="button"
                disabled={page + 1 >= pages}
                onClick={() => setPage(page + 1)}
                className={buttonVariants({ variant: "outline" })}
              >
                {t.adminIdeasNext}
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** A22: every opportunity but drafts, in Member posts, Admin posts and Public listings (O28). */
export function AdminOpportunities({ api }: { api: AdminOpportunitiesApi }) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<OpportunityTab>("member");
  const tabs = [
    { key: "member" as const, label: t.aoTabMember },
    { key: "admin" as const, label: t.aoTabAdmin },
    { key: "public" as const, label: t.aoTabPublic },
  ];
  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle subtitle={t.aoIntro}>{t.adminNavOpportunities}</ScreenTitle>
      <div role="tablist" aria-label={t.adminNavOpportunities} className="flex flex-wrap gap-2">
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
      <List key={tab} api={api} tab={tab} />
    </div>
  );
}
