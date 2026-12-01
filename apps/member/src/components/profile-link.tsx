import AsyncStorage from "@react-native-async-storage/async-storage";
import { usePathname } from "expo-router";
import CircleUser from "lucide-react-native/icons/circle-user";
import X from "lucide-react-native/icons/x";
import { useEffect, useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { useLanguage } from "../lib/language";
import { myId, supabase } from "../lib/supabase";
import { LinkButton } from "./link-button";
import { useLook } from "./look";
import { usePalette } from "./palette";

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

function useProfileButton() {
  const { looking } = useLook();
  const [initials, setInitials] = useState<string | null>(null);
  const [showTip, setShowTip] = useState(false);
  const pathname = usePathname();
  useEffect(() => setShowTip(false), [pathname]);
  useEffect(() => {
    let live = true;
    (async () => {
      const id = await myId();
      if (!id) return;
      const { data: row } = await supabase
        .from("profiles")
        .select("full_name, profession, certifications")
        .eq("member_id", id)
        .maybeSingle();
      const name = row?.full_name ?? "";
      if (live && name.trim()) setInitials(initialsOf(name));
      if (!live || looking || !row?.profession?.trim() || row.certifications?.trim()) return;

      // Preview the tip on each development reload without consuming the daily reminder.
      if (process.env.NODE_ENV === "development") {
        setShowTip(true);
        return;
      }

      const key = `kc:certificate-tip:${id}`;
      const today = new Date().toDateString();
      if ((await AsyncStorage.getItem(key)) === today || !live) return;
      await AsyncStorage.setItem(key, today);
      if (live) setShowTip(true);
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [looking]);
  return { initials, showTip, closeTip: () => setShowTip(false) };
}

/** The account button in the header: the member's initials in a maroon square, as on the canvas. */
export function ProfileLink({ color }: { color: string }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const { initials, showTip, closeTip } = useProfileButton();
  const onDark = color.toLowerCase() === "#ffffff";
  return (
    <View style={{ position: "relative", zIndex: 20 }}>
      <LinkButton
        href="/account"
        label={t.myAccount}
        className="h-11 w-11 items-center justify-center rounded-xl"
      >
        {initials ? (
          <View
            className={`h-9 w-9 items-center justify-center rounded-[10px] ${onDark ? "bg-blue-soft" : "bg-navy"}`}
          >
            <Text
              className={`font-figtree-extrabold text-[15px] ${onDark ? "text-navy" : "text-navy-ink"}`}
            >
              {initials}
            </Text>
          </View>
        ) : (
          <CircleUser size={22} color={color} aria-hidden />
        )}
      </LinkButton>
      {showTip ? (
        <View
          style={{ position: "absolute", top: 60, right: 0, width: Math.min(280, width - 32) }}
          className="gap-1 rounded-xl border border-line-2 bg-surface p-3 shadow-md"
        >
          <View
            aria-hidden
            pointerEvents="none"
            style={{
              position: "absolute",
              top: -6,
              right: 15,
              width: 12,
              height: 12,
              transform: [{ rotate: "45deg" }],
            }}
            className="border-l border-t border-line-2 bg-surface"
          />
          <View className="flex-row items-center justify-between gap-1">
            <Text className="flex-1 font-figtree-bold text-sm text-ink">
              {t.myProfilesBadgeTitle}
            </Text>
            <Pressable
              role="button"
              aria-label={t.closeSheet}
              onPress={closeTip}
              className="h-11 w-11 items-center justify-center rounded-lg"
            >
              <X size={18} color={palette.ink2} aria-hidden />
            </Pressable>
          </View>
          <Text className="font-figtree text-sm text-ink-2">{t.myProfilesCertificates}</Text>
          <LinkButton href="/profile/edit" className="min-h-[44px] justify-center self-start">
            <Text className="font-figtree-semibold text-sm text-navy underline">
              {t.myProfilesAddCertificates}
            </Text>
          </LinkButton>
        </View>
      ) : null}
    </View>
  );
}
