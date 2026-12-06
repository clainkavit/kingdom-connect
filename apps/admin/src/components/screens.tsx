"use client";

import { adminNavFor, adminPhoneTabs, moreItems, type TextKey } from "@kingdom-connect/shared";
import Link from "next/link";
import { useLanguage } from "@/lib/language";
import { EmptyState } from "./states";

export function ScreenTitle({
  children,
  eyebrow,
  subtitle,
}: {
  children: React.ReactNode;
  eyebrow?: React.ReactNode;
  subtitle?: React.ReactNode;
}) {
  return (
    <header className="mb-4 flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 shadow-card sm:p-6">
      {eyebrow ? <p className="text-sm font-medium text-ink-2">{eyebrow}</p> : null}
      <h1 className="text-2xl font-bold tracking-tight text-primary [overflow-wrap:anywhere] sm:text-3xl">
        {children}
      </h1>
      {subtitle ? (
        <p className="max-w-prose text-sm leading-relaxed text-ink-2">{subtitle}</p>
      ) : null}
    </header>
  );
}

export function ComingSoon({ titleKey }: { titleKey: TextKey }) {
  const { t } = useLanguage();
  return (
    <>
      <ScreenTitle>{t[titleKey]}</ScreenTitle>
      <EmptyState title={t.comingSoonTitle} message={t.comingSoonMessage} />
    </>
  );
}

export function MoreList({ superAdmin = false }: { superAdmin?: boolean }) {
  const { t } = useLanguage();
  return (
    <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-card">
      {moreItems(adminNavFor(superAdmin), adminPhoneTabs).map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-label={t[item.key]}
            className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-foreground hover:bg-surface-2 focus-visible:outline-offset-[-3px]"
          >
            <span>{t[item.key]}</span>
            <span aria-hidden className="text-muted-foreground">
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
