import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { LinkButton } from "./link-button";
import { usePalette } from "./palette";

export function MobileDetailHero({
  back,
  title,
  icon: Icon,
  badges,
  action,
  children,
}: {
  back: { href: string; label: string };
  title: string;
  icon: typeof ChevronLeft;
  badges?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View>
      <LinkButton
        href={back.href}
        label={back.label}
        className="min-h-[48px] flex-row items-center gap-1.5 self-start"
      >
        <ChevronLeft size={18} color={palette.navy} aria-hidden />
        <Text className="shrink font-figtree-semibold text-sm text-navy">{back.label}</Text>
      </LinkButton>
      <View className="gap-3.5 rounded-[24px] border border-line bg-blue-soft px-4 py-4">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <View className="h-12 w-12 items-center justify-center rounded-[14px] bg-surface">
            <Icon size={22} color={palette.navy} aria-hidden />
          </View>
          {action}
        </View>
        {badges ? <View className="flex-row flex-wrap gap-1.5">{badges}</View> : null}
        <Text
          role="heading"
          aria-level={1}
          className="font-figtree-extrabold text-[26px] leading-[33px] text-navy"
        >
          {title}
        </Text>
        {children ? <View className="gap-2 border-t border-line pt-3">{children}</View> : null}
      </View>
    </View>
  );
}

export function DetailMeta({ icon: Icon, value }: { icon: typeof ChevronLeft; value: string }) {
  const palette = usePalette();
  return (
    <View className="flex-row items-start gap-2">
      <View className="pt-0.5">
        <Icon size={16} color={palette.navy} aria-hidden />
      </View>
      <Text className="min-w-0 flex-1 font-figtree-medium text-[14px] leading-5 text-ink">
        {value}
      </Text>
    </View>
  );
}

export function MobileDetailSection({ children }: { children: ReactNode }) {
  return <View className="gap-3 rounded-card border border-line bg-surface p-4">{children}</View>;
}
