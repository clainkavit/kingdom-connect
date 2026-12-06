"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/language";
import type { LicenceItem, ReverificationApi } from "@/lib/reverification";
import { EmptyState, ErrorState, LoadingRows } from "./states";

function LicenceList({
  title,
  items,
  expired = false,
}: {
  title: string;
  items: LicenceItem[];
  expired?: boolean;
}) {
  const { t } = useLanguage();
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="overflow-hidden rounded-xl border bg-card shadow-card">
      <header
        className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${expired ? "bg-warn-soft text-warn-text" : "bg-surface-2 text-foreground"}`}
      >
        <h2 className="text-base font-bold">{title}</h2>
        <span className="rounded-lg bg-card px-2 py-1 text-sm font-semibold tabular-nums text-foreground">
          {items.length}
        </span>
      </header>
      <ul className="divide-y">
        {items.map((item) => (
          <li
            key={item.businessId}
            className="grid gap-2 px-4 py-4 min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(9rem,auto)_minmax(9rem,auto)] min-[1100px]:items-center"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="[overflow-wrap:anywhere] text-[15px] font-semibold text-foreground">
                {item.name}
              </span>
              <span className="text-[13px] text-ink-2">
                @{item.ownerUsername} · {item.level === 3 ? t.queueTypePoster : t.queueTypeBusiness}
              </span>
            </span>
            <span className="text-sm text-ink-2">{t.licenceEnds(item.expiresOn)}</span>
            {item.renewal ? (
              <Link
                href={`/verification/business/${item.renewal.id}`}
                className="flex min-h-12 w-fit items-center gap-2 rounded-lg border border-line-2 px-3 text-sm font-semibold text-primary hover:bg-blue-soft"
              >
                {item.renewal.status === "pending" ? t.renewalWaiting : t.renewalRejected}
                <ArrowUpRight size={15} aria-hidden />
              </Link>
            ) : (
              <span className="text-sm text-ink-2">{t.noRenewalYet}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A08: expired licences and licences ending in the next 30 days, with any renewal waiting (B04). */
export function Reverification({ api }: { api: ReverificationApi }) {
  const { t } = useLanguage();
  const [items, setItems] = useState<LicenceItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api.list().then(
      (loaded) => live && setItems(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, attempt]);

  return (
    <>
      <header className="mb-5 rounded-xl border bg-card p-4 shadow-card sm:p-6">
        <h1 className="text-2xl font-bold text-primary sm:text-3xl">{t.adminNavReverification}</h1>
      </header>
      {failed ? (
        <ErrorState
          message={t.reverificationLoadFailed}
          onRetry={() => {
            setFailed(false);
            setItems(null);
            setAttempt((a) => a + 1);
          }}
        />
      ) : !items ? (
        <LoadingRows />
      ) : items.length === 0 ? (
        <EmptyState title={t.reverificationEmptyTitle} message={t.reverificationEmptyMessage} />
      ) : (
        <div className="flex flex-col gap-6">
          <LicenceList
            expired
            title={t.reverificationExpired}
            items={items.filter((i) => i.expired)}
          />
          <LicenceList title={t.reverificationExpiring} items={items.filter((i) => !i.expired)} />
        </div>
      )}
    </>
  );
}
