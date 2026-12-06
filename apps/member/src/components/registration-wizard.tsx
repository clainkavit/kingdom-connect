import {
  type FieldProblem,
  type IdType,
  nextVerifyStep,
  type PhotoProblem,
  previousVerifyStep,
  VERIFY_STEPS,
  shownStepNumber,
  CHECK_AND_SEND,
  type RegistrationDraft,
  type SaveIdentityResult,
  stepProblems,
  type SubmitResult,
} from "@kingdom-connect/shared";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useLanguage } from "../lib/language";
import type { CheckProblem } from "../lib/photo-checks/rules";
import type { Option, SavedDraft } from "../lib/registration";
import { Button, Message } from "./form";
import { usePhoneHeader } from "./phone-header";
import { usePhone } from "./sheet";
import { VerifyOverview, verifyStepTitles } from "./verify-overview";
import { CategoryStep, DetailsStep, IdentityStep, PersonalStep, ReviewStep } from "./wizard-steps";

export type CheckFailure = `check_${CheckProblem}`;

export type PhotoResult =
  | "uploaded"
  | "uploaded_unchecked"
  | "cancelled"
  | PhotoProblem
  | CheckFailure
  | "unreadable"
  | "network";

const isCheckFailure = (result: PhotoResult): result is CheckFailure => result.startsWith("check_");

/** What the ID and photos step shows under one photo while it is checked, or after a check refused it. */
export type PhotoState = { checking: true } | { failed: CheckFailure };

export type WizardApi = {
  saveDraft: (step: number, draft: RegistrationDraft) => Promise<void>;
  saveIdentity: (identity: {
    idType: IdType;
    idNumber: string;
    idExpiresOn?: string;
  }) => Promise<SaveIdentityResult>;
  pickAndUploadPhoto: (kind: "face" | "id", onChecking?: () => void) => Promise<PhotoResult>;
  /** Starts loading the photo checks when the ID and photos step opens (R33). */
  preparePhotoChecks?: () => void;
  submit: () => Promise<SubmitResult>;
  regions: () => Promise<Option[]>;
  districts: (regionId: string) => Promise<Option[]>;
  sectors: () => Promise<Option[]>;
};

/** A draft saved on a step that is not shown, such as the terms, opens on Check and send. */
const shownStep = (step: number) => (verifyStepTitles[step] ? step : CHECK_AND_SEND);

/** Verify your identity (S05, R28): five steps in the profile, each saved before moving on. */
export function RegistrationWizard({
  initial,
  api,
  onSubmitted,
}: {
  initial: SavedDraft;
  api: WizardApi;
  onSubmitted: () => void;
}) {
  const { t } = useLanguage();
  const phone = usePhone();
  const [overview, setOverview] = useState(true);
  const [step, setStep] = useState(shownStep(initial.step));
  const [draft, setDraft] = useState<RegistrationDraft>(initial.data);
  const [problems, setProblems] = useState<Record<string, FieldProblem>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [idMessage, setIdMessage] = useState<string | null>(null);
  const [idProblem, setIdProblem] = useState<FieldProblem | null>(null);
  const [photoStates, setPhotoStates] = useState<Partial<Record<"face" | "id", PhotoState>>>({});
  const [regions, setRegions] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [sectors, setSectors] = useState<Option[]>([]);

  useEffect(() => {
    api.regions().then(setRegions);
    api.sectors().then(setSectors);
  }, [api]);

  useEffect(() => {
    if (draft.regionId) api.districts(draft.regionId).then(setDistricts);
  }, [api, draft.regionId]);

  useEffect(() => {
    if (step === 4 && !overview) api.preparePhotoChecks?.();
  }, [api, step, overview]);

  const update = (change: Partial<RegistrationDraft>) => setDraft({ ...draft, ...change });

  const go = async (next: number, data: RegistrationDraft = draft) => {
    setBusy(true);
    setMessage(null);
    try {
      await api.saveDraft(next, data);
      setStep(next);
      setProblems({});
    } catch {
      setMessage(t.network);
    } finally {
      setBusy(false);
    }
  };

  const nextStep = () => {
    const found = stepProblems(step, draft);
    setProblems(found);
    if (Object.keys(found).length === 0) go(nextVerifyStep(step));
  };

  const saveId = async (idNumber: string) => {
    if (!draft.idType) return;
    setBusy(true);
    setIdMessage(null);
    setIdProblem(null);
    const result = await api.saveIdentity({
      idType: draft.idType,
      idNumber,
      ...(draft.idExpiresOn ? { idExpiresOn: draft.idExpiresOn } : {}),
    });
    setBusy(false);
    if (result.kind === "saved") {
      const next = { ...draft, identitySaved: true };
      setDraft(next);
      await api.saveDraft(step, next).catch(() => setMessage(t.network));
    } else if (result.kind === "duplicate") setIdMessage(t.idDuplicate);
    else if (result.kind === "too_many") setIdMessage(t.idTooManyTries);
    else if (result.kind === "invalid") setIdProblem(result.problem);
    else setIdMessage(t.network);
  };

  const photoMessages: Record<
    Exclude<PhotoResult, "uploaded" | "uploaded_unchecked" | "cancelled" | CheckFailure>,
    string
  > = {
    photo_type: t.photoWrongType,
    photo_size: t.photoTooBig,
    unreadable: t.photoUnreadable,
    network: t.network,
  };

  const pickPhoto = async (kind: "face" | "id") => {
    setBusy(true);
    setMessage(null);
    const showPhoto = (state: PhotoState | null) =>
      setPhotoStates((states) => ({ ...states, [kind]: state ?? undefined }));
    showPhoto(null);
    try {
      const result = await api.pickAndUploadPhoto(kind, () => showPhoto({ checking: true }));
      showPhoto(null);
      if (result === "uploaded" || result === "uploaded_unchecked") {
        const next: RegistrationDraft = {
          ...draft,
          [kind === "face" ? "facePhoto" : "idPhoto"]: true,
          photoChecks: {
            ...draft.photoChecks,
            [kind]: result === "uploaded" ? "passed" : "skipped",
          },
        };
        setDraft(next);
        await api.saveDraft(step, next);
      } else if (isCheckFailure(result)) showPhoto({ failed: result });
      else if (result !== "cancelled") setMessage(photoMessages[result]);
    } catch {
      showPhoto(null);
      setMessage(t.network);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    const result = await api.submit();
    setBusy(false);
    if (result.kind === "submitted") return onSubmitted();
    if (result.kind === "incomplete") {
      setOverview(false);
      setStep(shownStep(result.step));
      setProblems(stepProblems(result.step, draft));
      return;
    }
    setMessage(t.network);
  };

  const labelOf = (kind: "region" | "district" | "sector", id: string | undefined) =>
    ({ region: regions, district: districts, sector: sectors })[kind].find((o) => o.value === id)
      ?.label;

  const props = { draft, update, problems };
  const inBand = usePhoneHeader(
    overview
      ? null
      : {
          back: { label: t.back, href: "/profile/verify", onPress: back },
          title: t[verifyStepTitles[step]!] as string,
          subtitle: t.stepOf(shownStepNumber(step), VERIFY_STEPS.length),
        },
    phone,
  );
  const titleClass = `font-figtree-extrabold text-navy ${phone ? "text-[24px] leading-[29px]" : "text-[32px] leading-[37px]"}`;
  const stepNumber = shownStepNumber(step);

  if (overview)
    return (
      <View className="gap-4">
        <Text role="heading" aria-level={1} className={titleClass}>
          {t.verifyTitle}
        </Text>
        <VerifyOverview
          draft={draft}
          current={step}
          onOpen={(next) => {
            setStep(next);
            setProblems({});
            setOverview(false);
          }}
        />
      </View>
    );

  function back() {
    if (step === VERIFY_STEPS[0]) {
      setMessage(null);
      setOverview(true);
      return;
    }
    go(previousVerifyStep(step));
  }

  return (
    <View className="gap-4">
      {inBand ? null : (
        <View className="items-start gap-2">
          <Text className="font-figtree-semibold text-sm text-blue">
            {t.stepOf(stepNumber, VERIFY_STEPS.length)}
          </Text>
          <Text
            key={step}
            role="heading"
            aria-level={1}
            className={`kc-feedback-enter ${titleClass}`}
          >
            {t[verifyStepTitles[step]!] as string}
          </Text>
        </View>
      )}

      <View
        role="progressbar"
        aria-label={t.verifyTitle}
        aria-valuemin={1}
        aria-valuemax={VERIFY_STEPS.length}
        aria-valuenow={stepNumber}
        className="flex-row gap-1.5"
      >
        {VERIFY_STEPS.map((value, index) => (
          <View
            key={value}
            className={`kc-progress-step h-1.5 flex-1 rounded-full ${index < stepNumber ? "bg-blue" : "bg-blue-soft"}`}
          />
        ))}
      </View>

      <View className="kc-verify-panel gap-4 rounded-card border border-line bg-surface px-4 py-5 sm:px-6 sm:py-6">
        {step === 1 ? <PersonalStep {...props} regions={regions} districts={districts} /> : null}
        {step === 2 ? <CategoryStep {...props} /> : null}
        {step === 3 ? <DetailsStep {...props} sectors={sectors} /> : null}
        {step === 4 ? (
          <IdentityStep
            {...props}
            busy={busy}
            onSaveId={saveId}
            onPickPhoto={pickPhoto}
            photoStates={photoStates}
            idMessage={idMessage}
            idProblem={idProblem}
          />
        ) : null}
        {step === 6 ? <ReviewStep draft={draft} labelOf={labelOf} onEdit={(n) => go(n)} /> : null}

        <Message text={message} />
        <View className="flex-row flex-wrap items-center justify-between gap-2.5 border-t border-line pt-4">
          <Button secondary label={t.back} onPress={back} disabled={busy} />
          {step < CHECK_AND_SEND ? (
            <Button label={t.verifySaveContinue} onPress={nextStep} disabled={busy} />
          ) : (
            <Button label={t.submitApplication} onPress={submit} disabled={busy} />
          )}
        </View>
      </View>
    </View>
  );
}
