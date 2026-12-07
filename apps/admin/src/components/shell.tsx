"use client";

import { adminNavFor, adminPhoneTabs, isCurrent, type NavItem } from "@kingdom-connect/shared";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { adminStatsApi } from "@/lib/admin-dashboard";
import { publicListingsApi } from "@/lib/public-listings";
import { staffMessagesApi } from "@/lib/staff-messages";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/language";
import { LanguageSwitch } from "./language-switch";
import { NavIcon } from "./nav-icon";

type NavCounts = Partial<Record<string, number>>;

/** The waiting counts beside the sidebar items, from the dashboard figures. */
function useNavCounts(): NavCounts {
  const [counts, setCounts] = useState<NavCounts>({});
  useEffect(() => {
    let live = true;
    Promise.all([adminStatsApi.stats(), adminStatsApi.overview()])
      .then(([stats, overview]) => {
        if (!live) return;
        setCounts((c) => ({
          ...c,
          "/verification":
            stats.pendingSubmittedAt.length +
            overview.pendingBusinessL2 +
            overview.pendingBusinessL3 +
            overview.pendingInvestor,
          "/moderation":
            overview.moderation.opportunities +
            overview.moderation.tenders +
            overview.moderation.ideas,
          "/reports": stats.openReportCases,
        }));
      })
      .catch(() => undefined);
    publicListingsApi
      .waitingCount()
      .then((waiting) => live && setCounts((c) => ({ ...c, "/public-listings": waiting })))
      .catch(() => undefined);
    staffMessagesApi
      .unreadCount()
      .then((waiting) => live && setCounts((c) => ({ ...c, "/messages": waiting })))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return counts;
}

function SidebarLink({
  item,
  current,
  count,
  collapsed,
}: {
  item: NavItem;
  current: boolean;
  count?: number;
  collapsed: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Link
      href={item.href}
      title={collapsed ? t[item.key] : undefined}
      aria-current={current ? "page" : undefined}
      className={cn(
        "relative flex min-h-12 items-center rounded-lg text-sm font-semibold text-sidebar-foreground hover:bg-sidebar-accent",
        collapsed ? "justify-center" : "gap-3 px-3",
        current && "bg-white/15 text-white hover:bg-white/20",
      )}
    >
      <NavIcon name={item.icon} size={18} />
      <span className={collapsed ? "sr-only" : "min-w-0 flex-1"}>{t[item.key]}</span>
      {count ? (
        <span
          className={cn(
            "grid place-items-center rounded-full bg-gold font-extrabold text-gold-ink",
            collapsed
              ? "absolute top-0.5 right-0.5 min-h-4 min-w-4 px-1 text-[10px]"
              : "h-6 min-w-6 px-1.5 text-xs",
          )}
        >
          {count}
        </span>
      ) : null}
    </Link>
  );
}

function Wordmark() {
  const { t, platformName } = useLanguage();
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/kc-crown-transparent.png"
        alt=""
        width={40}
        height={40}
        className="size-10 shrink-0 object-contain"
      />
      <div className="min-w-0 leading-tight [overflow-wrap:anywhere]">
        <div className="text-[16px] font-extrabold text-white">
          {platformName || "Kingdom Connect"}
        </div>
        <div className="text-xs font-extrabold tracking-[0.08em] text-gold uppercase">
          {t.adminLabel}
        </div>
      </div>
    </div>
  );
}

function TabLink({ item, current, count }: { item: NavItem; current: boolean; count?: number }) {
  const { t } = useLanguage();
  return (
    <Link
      href={item.href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-12 min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-1 text-center text-[11px] leading-tight font-semibold text-ink-2",
        current && "font-bold text-primary",
      )}
    >
      <span
        className={cn(
          "relative grid h-8 w-12 place-items-center rounded-full",
          current && "bg-blue-soft",
        )}
      >
        <NavIcon name={item.icon} size={20} />
        {count ? (
          <span className="absolute -top-1 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-1 text-[10px] font-extrabold text-primary-foreground">
            {count}
          </span>
        ) : null}
      </span>
      <span>{t[item.key]}</span>
    </Link>
  );
}

export function AdminShell({
  children,
  onSignOut,
  superAdmin = false,
}: {
  children: React.ReactNode;
  onSignOut?: () => void;
  superAdmin?: boolean;
}) {
  const pathname = usePathname();
  const { t, language } = useLanguage();
  const counts = useNavCounts();
  const [collapsed, setCollapsed] = useState(false);
  const sidebarId = useId();
  const sidebarToggle =
    language === "sw"
      ? collapsed
        ? "Panua menyu ya pembeni"
        : "Kunja menyu ya pembeni"
      : collapsed
        ? "Expand sidebar"
        : "Collapse sidebar";
  const SidebarToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <div className="flex min-h-dvh flex-col bg-background min-[881px]:flex-row min-[881px]:bg-sidebar">
      <header className="flex items-center gap-3 bg-sidebar px-5 pt-4 pb-3 min-[881px]:hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/kc-crown-transparent.png"
          alt=""
          width={36}
          height={36}
          className="size-9 object-contain"
        />
        <span className="text-xs font-extrabold tracking-[0.08em] text-gold uppercase">
          {t.adminLabel}
        </span>
      </header>
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 min-[881px]:block",
          collapsed ? "w-[4.5rem]" : "w-[clamp(13rem,22vw,17rem)]",
        )}
      >
        <div className="flex h-full min-h-0 flex-col bg-sidebar">
          <div
            className={cn(
              "flex shrink-0 items-center gap-2 pt-5 pb-3",
              collapsed ? "justify-center" : "justify-between px-3",
            )}
          >
            {collapsed ? null : <Wordmark />}
            <button
              type="button"
              aria-label={sidebarToggle}
              title={sidebarToggle}
              aria-expanded={!collapsed}
              aria-controls={sidebarId}
              onClick={() => setCollapsed((current) => !current)}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-sidebar-foreground hover:bg-sidebar-accent"
            >
              <SidebarToggleIcon size={20} aria-hidden />
            </button>
          </div>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain py-2 [scrollbar-color:var(--sidebar-accent)_transparent] [scrollbar-width:thin]",
              collapsed ? "px-2" : "px-3",
            )}
          >
            <nav id={sidebarId} aria-label={t.adminMenu} className="flex flex-col gap-0.5">
              {adminNavFor(superAdmin).map((item) => (
                <SidebarLink
                  key={item.href}
                  item={item}
                  current={isCurrent(pathname, item)}
                  count={counts[item.href]}
                  collapsed={collapsed}
                />
              ))}
            </nav>
            {collapsed ? null : (
              <p className="px-2 pt-6 pb-2 text-[13px] leading-[19px] text-navy-ink">
                {t.adminSidebarNote}
              </p>
            )}
          </div>
          <div
            className={cn(
              "flex shrink-0 items-center gap-2 border-t border-sidebar-border py-3",
              collapsed ? "flex-col" : "flex-wrap justify-between px-4",
            )}
          >
            <LanguageSwitch onNavy pill stacked={collapsed} />
            {onSignOut ? (
              <button
                type="button"
                onClick={onSignOut}
                title={collapsed ? t.logOut : undefined}
                aria-label={t.logOut}
                className={cn(
                  "min-h-11 text-sm font-semibold text-white",
                  collapsed
                    ? "grid w-11 place-items-center rounded-lg hover:bg-sidebar-accent"
                    : "underline underline-offset-2",
                )}
              >
                {collapsed ? <LogOut size={18} aria-hidden /> : t.logOut}
              </button>
            ) : null}
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-background px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] min-[881px]:px-7 min-[881px]:py-6">
        {children}
      </main>
      <nav
        aria-label={t.adminTabs}
        className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card px-1 pb-[max(env(safe-area-inset-bottom),6px)] pt-1.5 min-[881px]:hidden"
      >
        {adminPhoneTabs.map((item) => (
          <TabLink
            key={item.href}
            item={item}
            current={isCurrent(pathname, item)}
            count={counts[item.href]}
          />
        ))}
      </nav>
    </div>
  );
}
