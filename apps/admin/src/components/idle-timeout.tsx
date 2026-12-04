"use client";

import { createIdleWatch, type IdleAccount } from "@kingdom-connect/shared";
import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/language";
import { Button } from "./ui/button";

export type IdleDeps = {
  read: () => Promise<string | null>;
  write: (stored: string) => Promise<void>;
  touch: () => Promise<unknown>;
  signOut: () => Promise<void>;
  now?: () => number;
};

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "wheel"] as const;

/** R35: signs staff out after 30 minutes with nothing happening, warning a minute before. */
export function IdleTimeout({
  account,
  session,
  deps,
  children,
}: {
  account: IdleAccount;
  session: string;
  deps: IdleDeps;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [ready, setReady] = useState(false);
  const [warning, setWarning] = useState(false);
  const [expired, setExpired] = useState(false);
  const watchRef = useRef<ReturnType<typeof createIdleWatch> | null>(null);

  useEffect(() => {
    const watch = createIdleWatch({
      account,
      session,
      now: deps.now ?? Date.now,
      read: deps.read,
      write: deps.write,
      touch: () => deps.touch().catch(() => undefined),
      onState: (state) => setWarning(state === "warn"),
      onExpired: () => {
        setExpired(true);
        void deps.signOut();
      },
    });
    watchRef.current = watch;
    void watch.start().then(() => setReady(true));

    const activity = () => watch.activity();
    const recheck = () => void watch.check();
    ACTIVITY_EVENTS.forEach((e) =>
      document.addEventListener(e, activity, { capture: true, passive: true }),
    );
    document.addEventListener("visibilitychange", recheck);
    return () => {
      watch.stop();
      ACTIVITY_EVENTS.forEach((e) => document.removeEventListener(e, activity, { capture: true }));
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [account, session, deps]);

  if (!ready || expired) return null;
  return (
    <>
      {children}
      {warning ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="idle-warning-title"
            className="flex w-full max-w-[420px] flex-col gap-3 rounded-xl bg-card p-5 shadow-lg"
          >
            <h2 id="idle-warning-title" className="text-lg font-semibold text-foreground">
              {t.idleWarnTitle}
            </h2>
            <p className="text-sm text-muted-foreground">{t.idleWarnBody}</p>
            <Button size="lg" autoFocus onClick={() => watchRef.current?.activity()}>
              {t.idleStay}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
