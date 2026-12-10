import Eye from "lucide-react-native/icons/eye";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import EyeOff from "lucide-react-native/icons/eye-off";
import Lock from "lucide-react-native/icons/lock";
import { emailProblem, eventStart, type FieldProblem, type Strings } from "@kingdom-connect/shared";
import { useEffect, useId, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Reveal } from "./motion";
import { useLanguage } from "../lib/language";
import { usePalette } from "./palette";

export function problemText(t: Strings, problem: FieldProblem | undefined): string | null {
  if (!problem) return null;
  return {
    required: t.problemRequired,
    username: t.problemUsername,
    email: t.problemEmail,
    phone: t.problemPhone,
    password: t.problemPassword,
    nida: t.problemNida,
    id_number: t.problemIdNumber,
    study_year: t.problemStudyYear,
  }[problem];
}

function Label({ text }: { text: string }) {
  return <Text className="font-figtree-semibold text-sm text-ink">{text}</Text>;
}

function Problem({ text, id }: { text: string | null; id?: string }) {
  if (!text) return null;
  return (
    <Text
      nativeID={id}
      aria-live="polite"
      className="kc-feedback-enter font-figtree text-[13px] text-bad-text"
    >
      {text}
    </Text>
  );
}

export function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  secure?: boolean;
  hint?: string;
  /** Who can see what is typed here; shown with a lock, even when the field has a problem. */
  privacy?: string;
  problem?: string | null;
  keyboardType?: "default" | "email-address" | "phone-pad" | "number-pad";
  accept?: RegExp;
  rejectedMessage?: string;
  format?: "date" | "time" | "two-digit-time";
  optional?: boolean;
  normalize?: (value: string) => string;
  validate?: (value: string) => string | null;
  multiline?: boolean;
  placeholder?: string;
}) {
  const { t } = useLanguage();
  const palette = usePalette();
  const [shown, setShown] = useState(false);
  const [touched, setTouched] = useState(false);
  const [rejected, setRejected] = useState(false);
  const problemId = useId();
  const pattern =
    props.accept ??
    (props.keyboardType === "number-pad"
      ? /^\d*$/
      : props.keyboardType === "phone-pad"
        ? /^\+?[\d\s()-]*$/
        : undefined);
  const value = props.value.trim();
  let formatProblem: string | null = null;
  if (value || !props.optional) {
    if (props.format === "date" && !eventStart(value, "12:00")) {
      formatProblem = t.fieldDateFormat;
    } else if (
      (props.format === "time" || props.format === "two-digit-time") &&
      (!eventStart("2000-01-01", value) ||
        (props.format === "two-digit-time" && !/^\d{2}:\d{2}$/.test(value)))
    ) {
      formatProblem = t.fieldTimeFormat;
    }
  }
  const inlineProblem =
    formatProblem ??
    (props.validate
      ? props.validate(props.value)
      : props.keyboardType === "email-address"
        ? problemText(t, emailProblem(props.value) ?? undefined)
        : null);
  const rejectedMessage =
    props.rejectedMessage ??
    (props.keyboardType === "phone-pad" ? t.fieldPhoneFormat : t.fieldNumberFormat);
  const problem =
    (rejected ? rejectedMessage : null) ?? props.problem ?? (touched ? inlineProblem : null);
  const input = (
    <TextInput
      aria-label={props.label}
      aria-invalid={Boolean(problem)}
      aria-describedby={problem && Platform.OS === "web" ? problemId : undefined}
      value={props.value}
      onChangeText={(typed) => {
        const value = props.normalize?.(typed) ?? typed;
        const valid = !pattern || pattern.test(value);
        setRejected(!valid);
        if (valid) props.onChange(value);
      }}
      onBlur={() => {
        setTouched(true);
        setRejected(false);
      }}
      secureTextEntry={props.secure && !shown}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={props.keyboardType ?? "default"}
      multiline={props.multiline}
      placeholder={props.placeholder}
      className={`border bg-surface font-figtree text-[15px] text-ink ${problem ? "border-bad" : "border-field"} ${props.multiline ? "min-h-[96px] rounded-[18px] px-4 py-3" : `min-h-[52px] rounded-full pl-5 ${props.secure ? "pr-14" : "pr-5"}`}`}
    />
  );
  const Icon = shown ? EyeOff : Eye;
  return (
    <View className="gap-1.5">
      <Label text={props.label} />
      {props.secure ? (
        <View>
          {input}
          <Pressable
            role="button"
            aria-label={`${shown ? t.hidePassword : t.showPassword}: ${props.label}`}
            onPress={() => setShown(!shown)}
            className="absolute top-0 right-1 bottom-0 w-12 items-center justify-center rounded-full active:opacity-60"
          >
            <Icon size={20} color={palette.ink2} />
          </Pressable>
        </View>
      ) : (
        input
      )}
      {props.hint && !problem ? (
        <Text className="font-figtree text-[13px] text-ink-2">{props.hint}</Text>
      ) : null}
      <Problem id={problemId} text={problem ?? null} />
      {props.privacy ? <PrivacyNote text={props.privacy} /> : null}
    </View>
  );
}

/**
 * While the action an onPress returns is still running, the button shows a spinner, says it is busy and
 * ignores further taps, so a slow connection never sends the same thing twice.
 */
export function Button(props: {
  label: string;
  onPress: () => unknown;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const palette = usePalette();
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const press = () => {
    if (running.current) return;
    const result = props.onPress();
    if (!(result instanceof Promise)) return;
    running.current = true;
    setPending(true);
    result
      .catch(() => undefined)
      .finally(() => {
        running.current = false;
        if (mounted.current) setPending(false);
      });
  };
  const off = props.disabled || pending;
  return (
    <Pressable
      role="button"
      aria-label={props.label}
      aria-disabled={off}
      aria-busy={pending}
      disabled={off}
      onPress={press}
      className={`flex-row items-center justify-center gap-2 rounded-full px-5 active:opacity-80 ${props.secondary ? "min-h-[44px] border border-line-2 bg-surface" : "min-h-[48px] border border-blue bg-blue"} ${props.disabled ? "opacity-50" : pending ? "opacity-80" : ""}`}
    >
      {pending ? (
        <ActivityIndicator size="small" color={props.secondary ? palette.navy : palette.blueInk} />
      ) : null}
      <Text
        className={
          props.secondary
            ? "shrink text-center font-figtree-semibold text-[14px] text-navy"
            : "shrink text-center font-figtree-semibold text-[15px] text-blue-ink"
        }
      >
        {props.label}
      </Text>
    </Pressable>
  );
}

export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      className="min-h-[52px] flex-row items-center gap-3"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-figtree-semibold text-[15px] text-ink">{label}</Text>
        {hint ? <Text className="font-figtree text-[13px] text-ink-2">{hint}</Text> : null}
      </View>
      <View
        className={`kc-switch-track h-7 w-12 justify-center rounded-full px-0.5 ${checked ? "items-end bg-blue" : "items-start bg-line"}`}
      >
        <View className="kc-switch-thumb h-6 w-6 rounded-full bg-surface" />
      </View>
    </Pressable>
  );
}

export function Message({ text, tone = "bad" }: { text: string | null; tone?: "bad" | "info" }) {
  if (!text) return null;
  return (
    <View
      role="alert"
      className={`kc-feedback-enter rounded-[18px] px-3 py-2.5 ${tone === "info" ? "bg-blue-soft" : "bg-bad-soft"}`}
    >
      <Text
        className={`font-figtree text-[13px] leading-[19px] ${tone === "info" ? "text-info-text" : "text-bad-text"}`}
      >
        {text}
      </Text>
    </View>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  problem,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  problem?: string | null;
}) {
  return (
    <View>
      <Pressable
        role="checkbox"
        aria-checked={checked}
        aria-label={label}
        onPress={() => onChange(!checked)}
        className="min-h-[44px] flex-row items-center gap-3"
      >
        <View
          className={`h-5 w-5 items-center justify-center rounded border ${checked ? "border-blue bg-blue" : "border-field bg-surface"}`}
        >
          {checked ? <Text className="font-figtree-bold text-xs text-white">✓</Text> : null}
        </View>
        <Text className="flex-1 font-figtree-semibold text-sm text-ink">{label}</Text>
      </Pressable>
      <Problem text={problem ?? null} />
    </View>
  );
}

export function HorizontalChipScroll({ children }: { children: React.ReactNode }) {
  if (Platform.OS === "web") {
    return <View className="kc-horizontal-chips flex-none p-0.5">{children}</View>;
  }
  return (
    <ScrollView
      horizontal
      directionalLockEnabled
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      className="flex-none"
      contentContainerClassName="p-0.5"
    >
      {children}
    </ScrollView>
  );
}

export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  problem,
  hideLabel,
  horizontal = false,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (value: T) => void;
  problem?: string | null;
  /** The canvas shows some choice rows without a visible label; screen readers still hear it. */
  hideLabel?: boolean;
  horizontal?: boolean;
}) {
  const choices = (
    <View
      role="radiogroup"
      aria-label={label}
      className={`flex-row gap-2 ${horizontal ? "" : "flex-wrap"}`}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <Pressable
            key={option.value}
            role="radio"
            aria-checked={on}
            aria-label={option.label}
            onPress={() => onChange(option.value)}
            className={`min-h-[44px] justify-center rounded-full px-4 ${horizontal ? "shrink-0 " : ""}${on ? "bg-navy" : "border border-line bg-surface"}`}
          >
            <Text
              numberOfLines={horizontal ? 1 : undefined}
              className={`text-sm ${on ? "font-figtree-bold text-white" : "font-figtree-semibold text-ink"}`}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View className="gap-1.5">
      {hideLabel ? null : <Label text={label} />}
      {horizontal ? <HorizontalChipScroll>{choices}</HorizontalChipScroll> : choices}
      <Problem text={problem ?? null} />
    </View>
  );
}

/** A labelled choice from a long list (regions, districts, sectors), with a search box. */
export function ChoiceList({
  label,
  options,
  value,
  onChange,
  problem,
  disabled,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string) => void;
  problem?: string | null;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const chosen = options.find((o) => o.value === value)?.label;
  const shown = options.filter((o) => o.label.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <View className="gap-1.5">
      <Label text={label} />
      <Pressable
        role="button"
        aria-label={`${label}: ${chosen ?? t.choose}`}
        aria-expanded={open}
        disabled={disabled}
        onPress={() => setOpen(!open)}
        className={`kc-choice-trigger min-h-[44px] flex-row items-center justify-between gap-2 rounded-full border bg-surface px-3 ${problem ? "border-bad" : "border-field"} ${disabled ? "opacity-50" : ""}`}
      >
        <Text
          className={`min-w-0 flex-1 font-figtree text-[15px] ${chosen ? "text-ink" : "text-ink-2"}`}
        >
          {chosen ?? t.choose}
        </Text>
        <ChevronDown
          size={17}
          color={palette.ink2}
          aria-hidden
          style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      <Reveal
        show={open}
        from="above"
        className="gap-2 rounded-[18px] border border-line-2 bg-surface p-2"
      >
        <TextInput
          aria-label={`${t.searchList}: ${label}`}
          value={search}
          onChangeText={setSearch}
          placeholder={t.searchList}
          className="min-h-[40px] rounded-lg border border-field px-3 font-figtree text-sm text-ink"
        />
        <ScrollView className="max-h-60" nestedScrollEnabled>
          {shown.map((option) => (
            <Pressable
              key={option.value}
              role="option"
              aria-selected={option.value === value}
              aria-label={option.label}
              onPress={() => {
                onChange(option.value);
                setOpen(false);
                setSearch("");
              }}
              className={`min-h-[40px] justify-center rounded-md px-3 ${option.value === value ? "bg-blue-soft" : ""}`}
            >
              <Text className="font-figtree text-[15px] text-ink">{option.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </Reveal>
      <Problem text={problem ?? null} />
    </View>
  );
}

/** A button that asks before it acts. */
export function ConfirmButton({
  label,
  question,
  confirmLabel,
  onConfirm,
}: {
  label: string;
  question: string;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!asking) return <Button secondary label={label} onPress={() => setAsking(true)} />;
  return (
    <View className="gap-2">
      <Text className="font-figtree text-sm text-ink">{question}</Text>
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={confirmLabel}
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            await onConfirm();
            setBusy(false);
            setAsking(false);
          }}
        />
        <Button secondary label={t.cancel} onPress={() => setAsking(false)} />
      </View>
    </View>
  );
}

/** A line saying who can see some private detail, with a lock in front. */
export function PrivacyNote({ text }: { text: string }) {
  const palette = usePalette();
  return (
    <View className="flex-row items-start gap-1.5">
      <View aria-hidden className="pt-0.5">
        <Lock size={13} color={palette.ink2} />
      </View>
      <Text className="flex-1 font-figtree text-[13px] leading-5 text-ink-2">{text}</Text>
    </View>
  );
}
