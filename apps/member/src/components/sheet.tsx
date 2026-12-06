import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useEffect, useState } from "react";
import { useLanguage } from "../lib/language";
import { Reveal, useReducedMotion } from "./motion";

const SHEET_EXIT_MS = 160;

/** Below this width the screen is a phone. */
export const PHONE_MAX = 880;

export const usePhone = () => useWindowDimensions().width <= PHONE_MAX;

/** Keeps web actions above the member dock. Native screens show them at the end. */
export const stickToBottom =
  Platform.OS === "web"
    ? ({ position: "sticky", bottom: "var(--kc-member-dock-space, 0px)" } as unknown as object)
    : undefined;

/** A panel that slides up from the bottom of the screen, with a title, Close, and buttons under the content. */
export function Sheet({
  open,
  title,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const web = Platform.OS === "web";
  const reducedMotion = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    setLeaving(!open);
  }
  useEffect(() => {
    if (!web || !leaving) return;
    if (reducedMotion) {
      setLeaving(false);
      return;
    }
    const timer = setTimeout(() => setLeaving(false), SHEET_EXIT_MS);
    return () => clearTimeout(timer);
  }, [web, leaving, reducedMotion]);

  const content = (
    <>
      <View className="kc-sheet-header flex-row items-center justify-between gap-2">
        <Text
          role="heading"
          aria-level={2}
          className="min-w-0 shrink font-figtree-bold text-lg text-ink"
        >
          {title}
        </Text>
        <Pressable
          role="button"
          aria-label={t.closeSheet}
          onPress={onClose}
          className="min-h-[44px] shrink-0 justify-center px-2"
        >
          <Text className="font-figtree-semibold text-sm text-blue">{t.closeSheet}</Text>
        </Pressable>
      </View>
      <ScrollView className="kc-sheet-scroll min-h-0" contentContainerClassName="gap-3 pb-2">
        {children}
      </ScrollView>
      {footer ? <View className="kc-sheet-footer">{footer}</View> : null}
    </>
  );
  const panel = "max-h-full shrink gap-3 rounded-t-[20px] bg-surface px-5 pb-6 pt-4";

  if (web)
    return (
      <Modal
        accessibilityLabel={title}
        visible={open || leaving}
        transparent
        animationType="none"
        onRequestClose={onClose}
      >
        <div
          className="kc-brand-web kc-sheet-web"
          data-open={open}
          inert={!open}
          aria-hidden={!open || undefined}
          style={{ "--kc-sheet-exit": `${SHEET_EXIT_MS}ms` } as React.CSSProperties}
        >
          <div className="kc-sheet-backdrop" aria-hidden="true" />
          <div className="kc-sheet-panel">
            <View className={panel}>{content}</View>
          </div>
        </div>
      </Modal>
    );

  return (
    <Modal visible={open || leaving} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <Reveal
          show={open}
          from="below"
          onGone={() => setLeaving(false)}
          role="dialog"
          aria-label={title}
          style={{ maxHeight: "88%" }}
          className={panel}
        >
          {content}
        </Reveal>
      </View>
    </Modal>
  );
}
