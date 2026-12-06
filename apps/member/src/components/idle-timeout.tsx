import { createIdleWatch, type IdleAccount } from "@kingdom-connect/shared";
import { useEffect, useRef, useState } from "react";
import { AppState, Modal, Platform, Text, View } from "react-native";
import { useLanguage } from "../lib/language";
import { Button } from "./form";

export type IdleDeps = {
  read: () => Promise<string | null>;
  write: (stored: string) => Promise<void>;
  touch: () => Promise<unknown>;
  signOut: () => Promise<void>;
  now?: () => number;
};

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "wheel"] as const;

/** R35: signs the member out after 24 hours with nothing happening, warning a minute before. */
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
    let removeListeners: () => void;
    if (Platform.OS === "web" && typeof document !== "undefined") {
      ACTIVITY_EVENTS.forEach((e) =>
        document.addEventListener(e, activity, { capture: true, passive: true }),
      );
      document.addEventListener("visibilitychange", recheck);
      removeListeners = () => {
        ACTIVITY_EVENTS.forEach((e) =>
          document.removeEventListener(e, activity, { capture: true }),
        );
        document.removeEventListener("visibilitychange", recheck);
      };
    } else {
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") recheck();
      });
      removeListeners = () => subscription.remove();
    }
    return () => {
      watch.stop();
      removeListeners();
    };
  }, [account, session, deps]);

  if (!ready || expired) return null;
  return (
    <View
      className="flex-1"
      onTouchStart={Platform.OS === "web" ? undefined : () => watchRef.current?.activity()}
    >
      {children}
      {warning ? (
        <Modal visible transparent animationType="fade">
          <View className="flex-1 items-center justify-center bg-black/40 px-4">
            <View
              role="alertdialog"
              aria-label={t.idleWarnTitle}
              className="w-full max-w-[420px] gap-3 rounded-[20px] bg-surface p-5"
            >
              <Text role="heading" aria-level={2} className="font-figtree-bold text-lg text-ink">
                {t.idleWarnTitle}
              </Text>
              <Text className="font-figtree text-[15px] leading-[22px] text-ink-2">
                {t.idleWarnBody}
              </Text>
              <Button label={t.idleStay} onPress={() => watchRef.current?.activity()} />
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}
