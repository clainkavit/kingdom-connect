import { Pressable, Text, View } from "react-native";
import { useLanguage } from "../lib/language";
import { LinkButton } from "./link-button";

type Action = { label: string; href: string };

export function SkeletonBlock({ className }: { className: string }) {
  return <View aria-hidden className={`kc-skeleton-block rounded-md bg-blue-soft ${className}`} />;
}

export function LoadingRows({ rows = 3 }: { rows?: number }) {
  const { t } = useLanguage();
  return (
    <View role="status" aria-label={t.loading} aria-busy className="gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <View
          key={i}
          testID="skeleton-row"
          aria-hidden
          className="flex-row items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3"
        >
          <SkeletonBlock className="h-10 w-10 rounded-xl" />
          <View className="min-w-0 flex-1 gap-2">
            <SkeletonBlock
              className={i % 2 === 0 ? "h-3.5 w-3/5 max-w-[22rem]" : "h-3.5 w-1/2 max-w-[18rem]"}
            />
            <SkeletonBlock className="h-3 w-2/5 max-w-[12rem]" />
          </View>
        </View>
      ))}
    </View>
  );
}

function StatePanel({
  title,
  message,
  children,
  compact = false,
}: {
  title: string;
  message: string;
  children?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <View
      className={
        compact
          ? "kc-feedback-enter gap-1.5 border-t border-line py-3"
          : "kc-feedback-enter items-center gap-2 rounded-card border border-line bg-surface px-6 py-10"
      }
    >
      <Text
        role="heading"
        aria-level={2}
        className={`font-figtree-semibold text-base text-ink ${compact ? "" : "text-center"}`}
      >
        {title}
      </Text>
      <Text className={`font-figtree text-sm text-ink-2 ${compact ? "" : "max-w-sm text-center"}`}>
        {message}
      </Text>
      {children ? <View className={compact ? "mt-1 self-start" : "mt-3"}>{children}</View> : null}
    </View>
  );
}

function ActionLink({ action }: { action: Action }) {
  return (
    <LinkButton href={action.href} className="rounded-lg bg-blue px-4 py-2.5">
      <Text className="font-figtree-semibold text-sm text-blue-ink">{action.label}</Text>
    </LinkButton>
  );
}

export function EmptyState({
  title,
  message,
  action,
  compact,
}: {
  title: string;
  message: string;
  action?: Action;
  compact?: boolean;
}) {
  return (
    <StatePanel title={title} message={message} compact={compact}>
      {action ? <ActionLink action={action} /> : null}
    </StatePanel>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <View
      role="alert"
      className="kc-feedback-enter items-center gap-3 rounded-card border border-line bg-bad-soft px-6 py-8"
    >
      <Text className="text-center font-figtree text-sm text-ink">{message}</Text>
      <Pressable
        role="button"
        aria-label={t.tryAgain}
        onPress={onRetry}
        className="rounded-lg border border-line bg-surface px-4 py-2.5"
      >
        <Text className="font-figtree-semibold text-sm text-ink">{t.tryAgain}</Text>
      </Pressable>
    </View>
  );
}

export function LockedState({
  screenName,
  reason,
  action,
}: {
  screenName: string;
  reason: string;
  action: Action;
}) {
  return (
    <StatePanel title={screenName} message={reason}>
      <ActionLink action={action} />
    </StatePanel>
  );
}

export function SlowConnectionBanner({ slow }: { slow: boolean }) {
  const { t } = useLanguage();
  if (!slow) return null;
  return (
    <View role="status" className="kc-feedback-enter rounded-md bg-warn-soft px-3 py-1.5">
      <Text className="font-figtree-medium text-xs text-warn">{t.slowConnection}</Text>
    </View>
  );
}
