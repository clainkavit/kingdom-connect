"use client";

import { CircleCheck, Flag, Lock, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { LanguageSwitch } from "./language-switch";

export function AuthCard({
  title,
  subtitle,
  badge: Badge,
  center = false,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  center?: boolean;
  children: React.ReactNode;
}) {
  const { t, platformName } = useLanguage();
  const points = [
    { icon: ShieldCheck, text: t.staffPointIdentity },
    { icon: CircleCheck, text: t.staffPointPosts },
    { icon: Flag, text: t.staffPointReports },
  ];
  return (
    <div className="grid min-h-dvh bg-background min-[881px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-card px-5 py-4 sm:px-8">
          <span className="flex min-w-0 items-center gap-3 sm:flex-col sm:items-start sm:gap-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/kc-crown-transparent.png"
              alt={platformName || "Kingdom Connect"}
              width={44}
              height={44}
              className="size-11 shrink-0 object-contain sm:hidden"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/kc-purple-wordmark.png"
              alt={platformName || "Kingdom Connect"}
              width={198}
              height={46}
              className="hidden h-auto w-[198px] shrink-0 rounded-lg sm:block"
            />
            <span className="text-xs font-medium text-ink-2">{t.staffConsoleShort}</span>
          </span>
          <LanguageSwitch pill />
        </header>
        <main className="mx-auto flex w-full max-w-[32rem] flex-1 flex-col justify-center px-5 py-8 sm:px-8 sm:py-12">
          <div className="flex flex-col gap-5 rounded-xl border bg-card p-5 shadow-card sm:p-8">
            <div className={`flex flex-col gap-2 ${center ? "items-center text-center" : ""}`}>
              <p className="flex items-center gap-2 text-sm font-medium text-ink-2">
                <Lock size={14} aria-hidden />
                {t.staffOnly}
              </p>
              {Badge ? <BadgeTile icon={Badge} /> : null}
              <h1 className="text-2xl font-bold tracking-tight text-primary sm:text-3xl">
                {title}
              </h1>
              {subtitle ? <p className="text-sm leading-relaxed text-ink-2">{subtitle}</p> : null}
            </div>
            {children}
          </div>
          <p className="mt-5 text-sm leading-relaxed text-ink-2">{t.staffNote}</p>
        </main>
      </div>
      <aside className="hidden flex-col justify-between gap-12 bg-sidebar px-10 py-12 min-[881px]:flex xl:px-16">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/kc-logo-purple.png"
            alt=""
            width={160}
            height={146}
            className="h-auto w-40 rounded-xl object-contain"
          />
          <span className="text-[13px] font-extrabold tracking-[0.08em] text-gold uppercase">
            {t.staffConsoleTag}
          </span>
        </div>
        <div className="flex max-w-[520px] flex-col gap-6">
          <p className="font-heading text-3xl leading-tight font-semibold xl:text-5xl text-white">
            {t.staffPanelTitle(platformName || "Kingdom Connect")}
          </p>
          <ul className="flex flex-col gap-3.5">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3.5 text-[17px] text-navy-ink">
                <span className="grid size-10 place-items-center rounded-[12px] bg-white/10 text-gold">
                  <Icon size={18} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="flex items-center gap-2 text-sm text-navy-ink">
          <Lock size={14} aria-hidden />
          {t.staffAuditNote}
        </p>
      </aside>
    </div>
  );
}

function BadgeTile({
  icon: Icon,
}: {
  icon: React.ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
}) {
  return (
    <span className="mb-3 grid size-[60px] place-items-center rounded-[16px] bg-primary text-primary-foreground">
      <Icon size={24} aria-hidden />
    </span>
  );
}
