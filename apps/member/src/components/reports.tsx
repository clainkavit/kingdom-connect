import { formatDate, reportReasonLabel, type TextKey } from "@kingdom-connect/shared";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import Clock from "lucide-react-native/icons/clock";
import Minus from "lucide-react-native/icons/minus";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import type { ConnectionsApi } from "../lib/connections";
import { useLanguage } from "../lib/language";
import {
  MAX_REPORT_NOTE,
  MAX_REPORTS_PER_DAY,
  MAX_SCREENSHOT_BYTES,
  REPORT_REASONS,
  screenshotProblem,
  type MyReport,
  type ReportReason,
  type ReportResult,
  type ReportsApi,
  type ReportTarget,
  type Screenshot,
} from "../lib/reports";
import { Button, ChoiceList, ConfirmButton, Field, Message } from "./form";
import { LinkButton } from "./link-button";
import { usePalette } from "./palette";
import { Section } from "./profile";
import { ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const outcomes = {
  open: {
    label: "outcomeOpen",
    Icon: Clock,
    surface: "bg-warn-soft",
    text: "text-warn-text",
    color: "warnText",
  },
  action_taken: {
    label: "outcomeActionTaken",
    Icon: Check,
    surface: "bg-good-soft",
    text: "text-good-text",
    color: "goodText",
  },
  no_action: {
    label: "outcomeNoAction",
    Icon: Minus,
    surface: "bg-bg",
    text: "text-ink-2",
    color: "ink2",
  },
} as const satisfies Record<
  MyReport["outcome"],
  { label: TextKey; Icon: typeof Clock; surface: string; text: string; color: string }
>;

function ReportRow({ report }: { report: MyReport }) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const { label, Icon, surface, text, color } = outcomes[report.outcome];
  return (
    <View
      role="listitem"
      className="kc-report-row flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4 sm:px-6"
    >
      <View className="min-w-0 gap-1">
        <Text className="font-figtree-bold text-base text-ink">{report.reference}</Text>
        <Text className="font-figtree text-sm text-ink-2">
          {formatDate(new Date(report.reportedAt), language)}
        </Text>
      </View>
      <View
        className={`max-w-full flex-row items-center gap-1.5 self-start rounded-lg px-3 py-1.5 ${surface}`}
      >
        <Icon size={15} color={palette[color]} aria-hidden />
        <Text className={`min-w-0 shrink font-figtree-semibold text-sm ${text}`}>{t[label]}</Text>
      </View>
    </View>
  );
}

/** S42: report a profile or a thread. The member behind it can be blocked from the success screen. */
export function ReportForm({
  api,
  target,
  memberId,
  connections,
}: {
  api: ReportsApi;
  target: ReportTarget;
  memberId: string | null;
  connections: ConnectionsApi;
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState("");
  const [shot, setShot] = useState<Screenshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [blocked, setBlocked] = useState(false);

  if (result && "reference" in result)
    return (
      <View className="gap-4">
        <ScreenTitle>{t.reportFormTitle}</ScreenTitle>
        <Message tone="info" text={result.kind === "sent" ? t.reportSent : t.alreadyReported} />
        <Text className="font-figtree-bold text-base text-ink">
          {t.reportReference(result.reference)}
        </Text>
        {memberId && !blocked ? (
          <ConfirmButton
            label={t.blockAfterReport}
            question={t.confirmBlockAfterReport}
            confirmLabel={t.confirmBlockButton}
            onConfirm={async () => {
              if (await connections.block(memberId).catch(() => false)) setBlocked(true);
              else setProblem(t.actionFailed);
            }}
          />
        ) : null}
        {blocked ? <Message tone="info" text={t.memberBlocked} /> : null}
        <Message text={problem} />
      </View>
    );

  const screenshotMessage = (problem: "screenshot_too_large" | "screenshot_wrong_type") =>
    problem === "screenshot_too_large"
      ? t.screenshotTooLarge(MAX_SCREENSHOT_BYTES / 1024 / 1024)
      : t.screenshotWrongType;
  const noteTooLong = [...note.trim()].length > MAX_REPORT_NOTE;

  const choose = async () => {
    setProblem(null);
    const picked = await api.pickScreenshot().catch(() => null);
    if (!picked) return;
    const wrong = screenshotProblem(picked);
    if (wrong) return setProblem(screenshotMessage(wrong));
    setShot(picked);
  };

  const send = async () => {
    if (!reason) return setProblem(t.chooseReason);
    setProblem(null);
    setBusy(true);
    const sent = await api
      .send(target, reason, note, shot)
      .catch(() => ({ kind: "failed" as const }));
    setBusy(false);
    if ("reference" in sent) return setResult(sent);
    setProblem(
      sent.kind === "failed"
        ? t.reportFailed
        : sent.kind === "daily_limit"
          ? t.reportDailyLimit(MAX_REPORTS_PER_DAY)
          : screenshotMessage(sent.kind),
    );
  };

  return (
    <View className="gap-4">
      <ScreenTitle>{t.reportFormTitle}</ScreenTitle>
      <Section title={t.reportReasonLabel}>
        <ChoiceList
          label={t.reportReasonLabel}
          options={REPORT_REASONS.map((r) => ({
            value: r,
            label: t[reportReasonLabel[r]] as string,
          }))}
          value={reason ?? undefined}
          onChange={(value) => setReason(value as ReportReason)}
        />
        <Field
          label={t.reportNoteLabel}
          value={note}
          onChange={setNote}
          multiline
          hint={t.reportNoteHint(MAX_REPORT_NOTE)}
          problem={
            [...note.trim()].length > MAX_REPORT_NOTE ? t.tooLongField(MAX_REPORT_NOTE) : null
          }
        />
        {shot ? (
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="font-figtree text-sm text-ink">{t.screenshotAdded}</Text>
            <Button secondary label={t.removeScreenshot} onPress={() => setShot(null)} />
          </View>
        ) : (
          <Button secondary label={t.addScreenshot} onPress={choose} />
        )}
      </Section>
      <Message text={problem} />
      <Button label={t.sendReport} onPress={send} disabled={busy || noteTooLong} />
    </View>
  );
}

/** S43: each report with its reference and outcome only. */
export function MyReports({ api }: { api: ReportsApi }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const [reports, setReports] = useState<MyReport[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let live = true;
    api.mine().then(
      (loaded) => live && setReports(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, reloads]);

  return (
    <View className="kc-brand-web kc-account kc-reports w-full max-w-[800px] gap-4 self-center">
      <LinkButton
        href="/account"
        label={t.myAccount}
        className="min-h-[48px] flex-row items-center gap-1.5 self-start rounded-lg"
      >
        <ChevronLeft size={18} color={palette.blue} aria-hidden />
        <Text className="font-figtree-semibold text-sm text-blue">{t.myAccount}</Text>
      </LinkButton>
      <View className="kc-account-intro gap-2 rounded-card border border-line bg-surface p-5 sm:p-6">
        <ScreenTitle>{t.myReportsTitle}</ScreenTitle>
        <Text className="font-figtree text-[15px] leading-[22px] text-ink-2">
          {t.myReportsIntro}
        </Text>
      </View>
      {failed ? (
        <ErrorState
          message={t.reportsLoadFailed}
          onRetry={() => {
            setFailed(false);
            setReloads((r) => r + 1);
          }}
        />
      ) : !reports ? (
        <View className="rounded-card border border-line bg-surface p-4 sm:p-6">
          <LoadingRows />
        </View>
      ) : reports.length === 0 ? (
        <EmptyState title={t.noReports} message={t.noReportsMessage} />
      ) : (
        <View
          role="list"
          aria-label={t.myReportsTitle}
          className="kc-feedback-enter rounded-card border border-line bg-surface"
        >
          {reports.map((report) => (
            <ReportRow key={report.reference} report={report} />
          ))}
        </View>
      )}
    </View>
  );
}
