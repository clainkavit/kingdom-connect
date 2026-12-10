import {
  addSkill,
  MAX_SKILL_LENGTH,
  MAX_SKILLS,
  profileLimits,
  type SkillProblem,
} from "@kingdom-connect/shared";
import { useEffect, useState } from "react";
import { Image, Platform, Pressable, Text, View } from "react-native";
import { useLanguage } from "../lib/language";
import type { Option } from "../lib/registration";
import type { Profile, ProfileApi, ProfileChanges } from "../lib/profile";
import { Button, ChoiceList, Field, Message } from "./form";
import { LinkButton } from "./link-button";
import { InPhoneBand } from "./phone-header";
import { ScreenTitle } from "./screens";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import Lock from "lucide-react-native/icons/lock";
import MapPin from "lucide-react-native/icons/map-pin";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import { usePalette } from "./palette";
import { usePhone } from "./sheet";

/** A canvas card: the title (17px bold), an optional "See all ›" style link on the right, then the content. */
export function Section({
  title,
  children,
  action,
  homeEmpty,
}: {
  title: string;
  children: React.ReactNode;
  action?: { label: string; href: string };
  homeEmpty?: boolean;
}) {
  return (
    <View
      {...(Platform.OS === "web" && homeEmpty ? { dataSet: { homeEmpty: "true" } } : {})}
      className="gap-3 rounded-card border border-line bg-surface px-5 py-5"
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text role="heading" aria-level={2} className="font-figtree-bold text-[17px] text-ink">
          {title}
        </Text>
        {action ? (
          <LinkButton
            href={action.href}
            label={action.label}
            className="-my-1.5 min-h-[44px] justify-center"
          >
            <Text className="font-figtree-semibold text-[14px] text-navy">{action.label} ›</Text>
          </LinkButton>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Body({ text }: { text: string }) {
  return <Text className="font-figtree text-[15px] leading-[22px] text-ink">{text}</Text>;
}

function Muted({ text }: { text: string }) {
  return <Text className="font-figtree text-sm text-ink-2">{text}</Text>;
}

export function Avatar({
  name,
  url,
  size = 72,
}: {
  name: string;
  url: string | null;
  size?: number;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
  if (url)
    return (
      <Image
        source={{ uri: url }}
        accessibilityLabel={name}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
    );
  const tones = [
    "bg-blue-soft text-navy",
    "bg-teal-soft text-teal",
    "bg-violet-soft text-violet",
    "bg-good-soft text-good-text",
  ];
  const [bg, fg] =
    tones[[...name].reduce((h, c) => (h + c.charCodeAt(0)) % 997, 0) % tones.length]!.split(" ");
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className={`items-center justify-center ${bg}`}
    >
      <Text
        className={`font-figtree-extrabold ${fg}`}
        style={{ fontSize: Math.round(size * 0.34) }}
      >
        {initials}
      </Text>
    </View>
  );
}

function SkillChips({ skills, onRemove }: { skills: string[]; onRemove?: (s: string) => void }) {
  const { t } = useLanguage();
  return (
    <View className="flex-row flex-wrap gap-2">
      {skills.map((skill) => (
        <View
          key={skill}
          className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-1.5 ${onRemove ? "bg-blue-soft" : "border border-line-2 bg-surface"}`}
        >
          <Text
            className={`text-sm ${onRemove ? "font-figtree-semibold text-info-text" : "font-figtree text-ink"}`}
          >
            {skill}
          </Text>
          {onRemove ? (
            <Pressable
              role="button"
              aria-label={t.removeSkill(skill)}
              onPress={() => onRemove(skill)}
              className="h-6 w-6 items-center justify-center"
            >
              <Text className="font-figtree-bold text-sm text-info-text">×</Text>
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function AddLink({ href, label }: { href: string; label: string }) {
  return (
    <LinkButton href={href} label={label} className="min-h-[44px] justify-center self-start">
      <Text className="font-figtree-semibold text-sm text-blue">+ {label}</Text>
    </LinkButton>
  );
}

/** What a member still needs on their own profile to be matched, ending in a scan for opportunities. */
export function NextSteps({ profile, home = false }: { profile: Profile; home?: boolean }) {
  const { t } = useLanguage();
  const steps = [
    { done: Boolean(profile.photoUrl), label: t.stepPhoto },
    { done: Boolean(profile.districtId), label: t.stepDistrict },
    { done: Boolean(profile.profession), label: t.stepProfession },
    { done: profile.skills.length > 0, label: t.stepSkills },
  ];
  const done = steps.filter((s) => s.done).length;
  if (home && done === steps.length) return null;
  if (home)
    return (
      <Section
        title={t.pymkCompleteProfile}
        action={{ label: t.editProfile, href: "/profile/edit" }}
      >
        <Muted text={t.stepsDone(done, steps.length)} />
        <View aria-hidden className="h-1.5 overflow-hidden rounded-full bg-blue-soft">
          <View
            className="h-full rounded-full bg-blue"
            style={{ width: `${(done / steps.length) * 100}%` }}
          />
        </View>
        {steps
          .filter((step) => !step.done)
          .map((step) => (
            <Text key={step.label} className="font-figtree text-sm text-ink">
              {step.label}
            </Text>
          ))}
      </Section>
    );
  const scan = (
    <LinkButton
      href="/opportunities/scan"
      label={t.actionScan}
      className="min-h-[44px] justify-center self-start"
    >
      <Text className="font-figtree-semibold text-sm text-blue">{t.actionScan}</Text>
    </LinkButton>
  );
  if (done === steps.length)
    return (
      <View className="flex-row flex-wrap items-center gap-x-3 rounded-card border border-line bg-surface px-4 py-2">
        <Text className="font-figtree text-sm text-ink-2">{t.profileReady}</Text>
        {scan}
      </View>
    );
  return (
    <Section title={t.nextStepsTitle}>
      <Muted text={t.stepsDone(done, steps.length)} />
      {steps.map((step) =>
        step.done ? (
          <View key={step.label} className="min-h-[44px] flex-row items-center gap-2">
            <Text aria-hidden className="font-figtree-bold text-sm text-good-text">
              ✓
            </Text>
            <Text className="font-figtree text-sm text-ink-2">{step.label}</Text>
          </View>
        ) : (
          <AddLink key={step.label} href="/profile/edit" label={step.label} />
        ),
      )}
      <View className="mt-1 border-t border-line pt-1">{scan}</View>
    </Section>
  );
}

/** S11: a member's profile. Contact details show only when the server returns them for a connection. */
export function ProfileView({
  profile,
  actions,
  ideas,
  references,
  hero,
  side,
}: {
  profile: Profile;
  actions?: React.ReactNode;
  /** The member's published ideas (I02); without it the section says ideas are coming. */
  ideas?: React.ReactNode;
  /** Work references (O18), which render their own section or nothing. */
  references?: React.ReactNode;
  /** The canvas computer layout: pills for the maroon hero and cards for the side column. */
  hero?: React.ReactNode;
  side?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const palette = usePalette();
  const phone = usePhone();
  const split = !phone;
  const first = profile.fullName.split(/\s+/)[0] ?? profile.fullName;
  const study = [profile.study.course, profile.study.institution, profile.study.year?.toString()]
    .filter(Boolean)
    .join(", ");

  const about = (
    <Section title={t.aboutTitle}>
      {profile.bio ? <Body text={profile.bio} /> : null}
      {profile.profession ? <Body text={profile.profession} /> : null}
      {profile.experience ? (
        <>
          <Muted text={t.experienceLabel} />
          <Body text={profile.experience} />
        </>
      ) : null}
      {profile.certifications ? (
        <>
          <Muted text={t.certificationsTitle} />
          <Body text={profile.certifications} />
        </>
      ) : profile.own && profile.profession ? (
        <View className="gap-1">
          <Muted text={t.myProfilesCertificates} />
          <AddLink href="/profile/edit" label={t.myProfilesAddCertificates} />
        </View>
      ) : null}
      {study ? <Muted text={t.studiedLine(study)} /> : null}
      {!profile.profession && !profile.bio && !profile.experience && !profile.certifications ? (
        profile.own ? (
          <AddLink href="/profile/edit" label={t.addAbout} />
        ) : (
          <Muted text={t.notGiven} />
        )
      ) : null}
    </Section>
  );
  const contact = profile.contact ? (
    <Section title={t.contactTitle}>
      {(
        [
          [t.phone, profile.contact.phone],
          [t.email, profile.contact.email],
          [t.address, profile.contact.address],
        ] as const
      ).map(([label, value]) =>
        value ? (
          <View key={label} className="gap-0.5">
            <Muted text={label} />
            <Body text={value} />
          </View>
        ) : null,
      )}
    </Section>
  ) : !profile.own ? (
    <Section title={t.contactDetailsTitle}>
      {[t.contactMaskedPhone, t.contactMaskedEmail].map((line) => (
        <View key={line} className="min-h-[40px] flex-row items-center gap-2.5">
          <Lock size={15} color={palette.ink2} aria-hidden />
          <Text className="font-figtree text-[14px] text-ink">{line}</Text>
        </View>
      ))}
      <Text className="font-figtree text-[13px] leading-5 text-ink-2">
        {t.contactMaskedNote(first)}
      </Text>
    </Section>
  ) : null;
  const skills = (
    <Section title={t.skillsTitle}>
      {profile.skills.length ? (
        <SkillChips skills={profile.skills} />
      ) : profile.own ? (
        <>
          <Muted text={t.noSkillsNudge} />
          <AddLink href="/profile/edit" label={t.addSkills} />
        </>
      ) : (
        <Muted text={t.notGiven} />
      )}
    </Section>
  );
  const ideasSection = (
    <Section title={t.ideasTitle}>{ideas ?? <Muted text={t.ideasComingSoon} />}</Section>
  );

  if (split)
    return (
      <View className="kc-brand-web kc-people kc-profile gap-4">
        {profile.own ? null : (
          <LinkButton
            href="/people"
            label={t.backToPeople}
            className="min-h-[48px] flex-row items-center gap-1.5 self-start"
          >
            <ChevronLeft size={16} color={palette.navy} aria-hidden />
            <Text className="font-figtree-semibold text-[15px] text-navy underline">
              {t.backToPeople}
            </Text>
          </LinkButton>
        )}
        <View className="kc-profile-hero flex-row flex-wrap items-center gap-5 rounded-card border border-line bg-surface p-6">
          <View className="rounded-full border-4 border-surface">
            <Avatar name={profile.fullName} url={profile.photoUrl} size={108} />
          </View>
          <View className="min-w-[240px] flex-1 gap-1.5">
            <Text
              role="heading"
              aria-level={1}
              className="font-figtree-extrabold text-[32px] leading-[37px] text-blue"
            >
              {profile.fullName}
            </Text>
            {profile.headline ? (
              <Text className="font-figtree text-[16px] text-ink">{profile.headline}</Text>
            ) : null}
            {profile.location ? (
              <View className="flex-row items-center gap-1.5">
                <MapPin size={14} color={palette.ink2} aria-hidden />
                <Text className="font-figtree text-[14px] text-ink-2">{profile.location}</Text>
              </View>
            ) : null}
            <View className="flex-row flex-wrap gap-2 pt-1">
              <View className="flex-row items-center gap-1 rounded-full bg-good-soft px-2.5 py-1">
                <ShieldCheck size={12} color={palette.good} aria-hidden />
                <Text className="font-figtree-bold text-[12px] text-good-text">
                  {t.homeVerifiedMember}
                </Text>
              </View>
            </View>
          </View>
          {profile.own ? (
            <LinkButton
              href="/profile/edit"
              label={t.editProfile}
              className="min-h-[48px] items-center justify-center rounded-full bg-blue-soft px-5"
            >
              <Text className="font-figtree-semibold text-[15px] text-navy">{t.editProfile}</Text>
            </LinkButton>
          ) : (
            hero
          )}
        </View>
        {profile.own && profile.hidden ? <Message tone="info" text={t.hiddenProfileNote} /> : null}
        <View className="kc-profile-columns flex-row items-start gap-4">
          <View className="min-w-0 flex-[1.7] gap-4">
            {profile.own ? <NextSteps profile={profile} /> : null}
            {about}
            {skills}
            {ideasSection}
            {references}
          </View>
          {contact || (!profile.own && (side || actions)) ? (
            <View className="min-w-0 flex-1 gap-4">
              {profile.own ? null : (side ?? actions)}
              {contact}
            </View>
          ) : null}
        </View>
      </View>
    );

  if (!profile.own)
    return (
      <View className="kc-brand-web kc-people kc-profile gap-4">
        <InPhoneBand
          back={{ label: t.backToPeople, href: "/people", short: t.navPeople }}
          title={profile.fullName}
          {...(profile.headline ? { subtitle: profile.headline } : {})}
          {...(profile.location ? { detail: profile.location } : {})}
          leading={
            <View className="rounded-full border-2 border-surface">
              <Avatar name={profile.fullName} url={profile.photoUrl} size={64} />
            </View>
          }
        />
        <View className="flex-row flex-wrap gap-2">
          <View className="flex-row items-center gap-1 rounded-full bg-good-soft px-2.5 py-1">
            <ShieldCheck size={12} color={palette.good} aria-hidden />
            <Text className="font-figtree-bold text-[12px] text-good-text">
              {t.homeVerifiedMember}
            </Text>
          </View>
        </View>
        {actions ?? null}
        {about}
        {skills}
        {contact}
        {ideasSection}
        {references}
      </View>
    );

  return (
    <View className="kc-brand-web kc-people kc-profile gap-4">
      <View className="kc-profile-hero flex-row flex-wrap items-center gap-3 rounded-card border border-line bg-surface p-4">
        <Avatar name={profile.fullName} url={profile.photoUrl} />
        <View className="min-w-[130px] flex-1 gap-1">
          <Text
            role="heading"
            aria-level={1}
            className="font-figtree-extrabold text-[24px] text-navy"
          >
            {profile.fullName}
          </Text>
          {profile.headline ? <Body text={profile.headline} /> : null}
          {profile.location ? <Muted text={profile.location} /> : null}
        </View>
        {profile.own ? (
          <LinkButton
            href="/profile/edit"
            label={t.editProfile}
            className="min-h-[44px] justify-center rounded-full border border-line-2 bg-surface px-4"
          >
            <Text className="font-figtree-semibold text-sm text-navy">{t.editProfile}</Text>
          </LinkButton>
        ) : null}
      </View>
      {!profile.own && actions ? actions : null}
      {profile.own && profile.hidden ? <Message tone="info" text={t.hiddenProfileNote} /> : null}
      {profile.own ? <NextSteps profile={profile} /> : null}
      {about}
      {contact}
      {skills}
      {ideasSection}
      {references}
    </View>
  );
}

type TextField = "headline" | "bio" | "profession" | "experience" | "certifications";
const textFields: TextField[] = ["headline", "bio", "profession", "experience", "certifications"];

/** S12: edit your own profile. The verified name is shown but cannot be changed here. */
export function ProfileEditor({
  initial,
  api,
  onSaved,
}: {
  initial: Profile;
  api: ProfileApi;
  onSaved: () => void;
}) {
  const { t, language } = useLanguage();
  const [changes, setChanges] = useState<ProfileChanges>({
    headline: initial.headline,
    bio: initial.bio,
    profession: initial.profession,
    experience: initial.experience,
    certifications: initial.certifications,
    regionId: initial.regionId,
    districtId: initial.districtId,
    study: initial.study,
  });
  const [skills, setSkills] = useState(initial.skills);
  const [typed, setTyped] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [skillProblem, setSkillProblem] = useState<SkillProblem | null>(null);
  const [photoUrl, setPhotoUrl] = useState(initial.photoUrl);
  const [regions, setRegions] = useState<Option[]>([]);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [tooLong, setTooLong] = useState<Partial<Record<TextField, boolean>>>({});
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const studyYear = changes.study.year;
  const invalidStudyYear = studyYear !== null && (studyYear < 1 || studyYear > 10);

  useEffect(() => {
    api.regions(language).then(setRegions);
  }, [api, language]);
  useEffect(() => {
    if (changes.regionId) api.districts(changes.regionId, language).then(setDistricts);
  }, [api, language, changes.regionId]);

  const skillMessage: Record<SkillProblem, string> = {
    too_long: t.skillTooLong(MAX_SKILL_LENGTH),
    too_many: t.skillTooMany(MAX_SKILLS),
  };

  const update = (next: Partial<ProfileChanges>) => setChanges((c) => ({ ...c, ...next }));

  const onType = async (value: string) => {
    setTyped(value);
    setSkillProblem(null);
    setSuggestions(value.trim() ? await api.suggestSkills(value) : []);
  };

  const add = (value: string) => {
    const result = addSkill(skills, value);
    setSkills(result.skills);
    setSkillProblem(result.problem ?? null);
    if (!result.problem) {
      setTyped("");
      setSuggestions([]);
    }
  };

  const save = async () => {
    const over = Object.fromEntries(
      textFields.map((f) => [f, changes[f].length > profileLimits[f]]),
    ) as Record<TextField, boolean>;
    setTooLong(over);
    if (Object.values(over).some(Boolean) || invalidStudyYear) return;
    setBusy(true);
    const [saved, skillsSaved] = await Promise.all([api.save(changes), api.setSkills(skills)]);
    setBusy(false);
    if (saved && skillsSaved === "done") return onSaved();
    if (skillsSaved === "too_many" || skillsSaved === "too_long") setSkillProblem(skillsSaved);
    setFailed(true);
  };

  const textField = (field: TextField, label: string, hint?: string, multiline?: boolean) => (
    <Field
      label={label}
      value={changes[field]}
      onChange={(value) => update({ [field]: value })}
      hint={hint}
      multiline={multiline}
      problem={tooLong[field] ? t.tooLongField(profileLimits[field]) : null}
    />
  );

  return (
    <View className="gap-4">
      <ScreenTitle>{t.editProfile}</ScreenTitle>
      <Section title={t.profilePhoto}>
        <View className="flex-row flex-wrap items-center gap-4">
          <Avatar name={initial.fullName} url={photoUrl} />
          <View className="flex-1 gap-2">
            <Muted text={t.profilePhotoHint} />
            <Button
              secondary
              label={photoUrl ? t.replacePhoto : t.choosePhoto}
              onPress={async () => {
                const url = await api.pickAndUploadPhoto().catch(() => null);
                if (url) setPhotoUrl(url);
              }}
            />
          </View>
        </View>
      </Section>
      <Section title={t.aboutTitle}>
        <Body text={initial.fullName} />
        <Muted text={t.nameLocked} />
        {textField("headline", t.headlineLabel, t.headlineHint)}
        {textField("profession", t.profession)}
        {textField("bio", t.bioLabel, undefined, true)}
        {textField("experience", t.experienceLabel, undefined, true)}
        {textField("certifications", t.certificationsLabel, t.certificationsHint)}
        <ChoiceList
          label={t.region}
          options={regions}
          value={changes.regionId ?? undefined}
          onChange={(regionId) => update({ regionId, districtId: null })}
        />
        <ChoiceList
          label={t.district}
          options={districts}
          value={changes.districtId ?? undefined}
          onChange={(districtId) => update({ districtId })}
          disabled={!changes.regionId}
        />
      </Section>
      <Section title={t.skillsTitle}>
        {skills.length ? (
          <SkillChips skills={skills} onRemove={(s) => setSkills(skills.filter((x) => x !== s))} />
        ) : (
          <Muted text={t.noSkillsNudge} />
        )}
        <Field
          label={t.skillsLabel}
          value={typed}
          onChange={onType}
          hint={t.skillsHint(MAX_SKILLS)}
          problem={skillProblem ? skillMessage[skillProblem] : null}
        />
        {suggestions.length ? (
          <View className="flex-row flex-wrap gap-2">
            {suggestions.map((s) => (
              <Pressable
                key={s}
                role="button"
                aria-label={s}
                onPress={() => add(s)}
                className="min-h-[40px] justify-center rounded-full border border-line px-3"
              >
                <Text className="font-figtree text-sm text-ink">{s}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <Button secondary label={t.addSkill} onPress={() => add(typed)} />
      </Section>
      <Section title={t.studyTitle}>
        <Field
          label={t.studyInstitution}
          value={changes.study.institution}
          onChange={(institution) => update({ study: { ...changes.study, institution } })}
        />
        <Field
          label={t.studyCourse}
          value={changes.study.course}
          onChange={(course) => update({ study: { ...changes.study, course } })}
        />
        <Field
          label={t.studyYear}
          value={changes.study.year?.toString() ?? ""}
          keyboardType="number-pad"
          accept={/^\d{0,2}$/}
          rejectedMessage={t.problemStudyYear}
          problem={invalidStudyYear ? t.problemStudyYear : null}
          onChange={(year) =>
            update({
              study: { ...changes.study, year: /^\d{1,2}$/.test(year) ? Number(year) : null },
            })
          }
        />
      </Section>
      <LinkButton
        href="/settings/privacy"
        label={t.privacyLink}
        className="min-h-[44px] flex-row items-center justify-between rounded-card border border-line bg-surface px-4"
      >
        <Text className="font-figtree-semibold text-sm text-ink">{t.privacyLink}</Text>
        <Text aria-hidden className="font-figtree text-[15px] text-ink-2">
          ›
        </Text>
      </LinkButton>
      <Message text={failed ? t.profileSaveFailed : null} />
      <Button label={t.saveProfile} onPress={save} disabled={busy} />
    </View>
  );
}
