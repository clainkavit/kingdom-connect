import {
  employmentTypes,
  formatDate,
  formatShortDate,
  type EmploymentType,
  scholarshipLevels,
  type Language,
  type ListingType,
  type ScholarshipLevel,
  type ScholarshipPlace,
  type Strings,
  type TextKey,
} from "@kingdom-connect/shared";
import { useState } from "react";
import Bookmark from "lucide-react-native/icons/bookmark";
import BookOpen from "lucide-react-native/icons/book-open";
import Briefcase from "lucide-react-native/icons/briefcase";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CircleDollarSign from "lucide-react-native/icons/circle-dollar-sign";
import Clock from "lucide-react-native/icons/clock";
import Copy from "lucide-react-native/icons/copy";
import Lock from "lucide-react-native/icons/lock";
import MapPin from "lucide-react-native/icons/map-pin";
import Plus from "lucide-react-native/icons/plus";
import ScanSearch from "lucide-react-native/icons/scan-search";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Store from "lucide-react-native/icons/store";
import Users from "lucide-react-native/icons/users";
import { Linking, Pressable, Text, View } from "react-native";
import type { JobAlertsApi } from "../lib/job-alerts";
import { useLanguage } from "../lib/language";
import { useSavedPosts } from "../lib/saved-posts";
import { reasonText } from "../lib/scan";
import { copyText } from "../lib/clipboard";
import { useAct } from "./look";
import {
  OPPORTUNITY_PAGE,
  type OpportunityBrowseApi,
  type OpportunityCard,
  type OpportunityDetail,
  type OpportunityFilters,
  type PostKind,
  type TenderDetails,
} from "../lib/opportunity-browse";
import { useLoad } from "./events";
import { useCachedLoad } from "../lib/cache";
import { Button, ChoiceList, Chips, Message } from "./form";
import {
  ClearAll,
  FilterBar,
  FilterCard,
  FilterMenu,
  FilterOptions,
  SearchBox,
} from "./filter-menu";
import { BusinessBadge } from "./directory";
import { FilterSheet } from "./filter-sheet";
import { stickToBottom, usePhone } from "./sheet";
import { LinkButton } from "./link-button";
import { InPhoneBand } from "./phone-header";
import { usePalette } from "./palette";
import { AlertSwitch } from "./job-alerts";
import { typeLabel } from "./opportunity-form";
import { YourSkillsForPost, type MySkillsApi } from "./your-skills";
import { ReportLink } from "./report-link";
import { PageHeader, ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const KINDS: PostKind[] = [
  "job",
  "partnership",
  "collaboration",
  "investment",
  "tender",
  "scholarship",
];

const levelLabel: Record<ScholarshipLevel, TextKey> = {
  undergraduate: "levelUndergraduate",
  masters: "levelMasters",
  phd: "levelPhd",
  short_programme: "levelShortProgramme",
  non_degree: "levelNonDegree",
};

const scholarshipPlace: Record<ScholarshipPlace, TextKey> = {
  abroad: "placeAbroad",
  online: "placeOnline",
  tanzania: "placeTanzania",
};

/** Switching the type keeps only the filters that type has: scholarships have level and field, not place or sector. */
function withKind(filters: OpportunityFilters, k: string): OpportunityFilters {
  const kind = k === "all" ? undefined : (k as PostKind);
  const scholarships = kind === "scholarship";
  return {
    ...filters,
    kind,
    employment: kind === undefined || kind === "job" ? filters.employment : undefined,
    region: scholarships ? undefined : filters.region,
    sector: scholarships ? undefined : filters.sector,
    level: scholarships ? filters.level : undefined,
    field: scholarships ? filters.field : undefined,
  };
}

const employmentLabel: Record<EmploymentType, TextKey> = {
  full_time: "empFullTime",
  part_time: "empPartTime",
  contract: "empContract",
  internship: "empInternship",
};

const POSTED_WITHIN = [1, 7, 30] as const;

const named = (n: { en: string; sw: string } | null, language: Language) =>
  n ? (language === "sw" ? n.sw : n.en) : null;

/** A closing date (YYYY-MM-DD, Tanzania) as the reader's day. */
export const closingDay = (date: string, language: Language) =>
  formatDate(new Date(`${date}T12:00:00+03:00`), language);

export function placeLine(t: Strings, post: OpportunityCard, language: Language): string {
  const s = post.scholarship;
  if (s)
    return s.place === "abroad" && s.country ? s.country : (t[scholarshipPlace[s.place]] as string);
  if (post.remote) return t.oppRemote;
  return [post.district, post.region]
    .filter((n): n is { en: string; sw: string } => n !== null)
    .map((n) => named(n, language))
    .join(", ");
}

/** Who the post is from; a public listing names its source. */
export const posterLine = (t: Strings, post: OpportunityCard): string =>
  post.publicSource ? t.oppPublicFrom(post.publicSource) : post.posterName;

/** The closing date, or Rolling for a scholarship that takes applications at any time. */
export function closesText(t: Strings, post: OpportunityCard, language: Language): string {
  return post.scholarship?.rolling
    ? t.oppRolling
    : t.oppCloses(closingDay(post.closingAt, language));
}

function roleLine(t: Strings, post: OpportunityCard, language: Language = "en"): string | null {
  const s = post.scholarship;
  if (s)
    return `${t[levelLabel[s.level]] as string} · ${language === "sw" ? s.field.sw : s.field.en}`;
  const parts = [
    post.role,
    post.employmentType ? (t[employmentLabel[post.employmentType]] as string) : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function Badge({ text, tone = "plain" }: { text: string; tone?: "plain" | "gold" }) {
  return (
    <Text
      className={`self-start rounded-full px-2.5 py-0.5 font-figtree-bold text-[12px] ${tone === "gold" ? "bg-warn-soft text-warn-text" : "bg-surface-2 text-ink-2"}`}
    >
      {text}
    </Text>
  );
}

/** O10: the bookmark that saves a post; with words on the post page, an icon alone on a card. */
export function SaveButton({
  saved,
  title,
  onPress,
  withWords,
}: {
  saved: boolean;
  title: string;
  onPress: () => void;
  withWords?: boolean;
}) {
  const { t } = useLanguage();
  const palette = usePalette();
  return (
    <Pressable
      role="button"
      aria-label={saved ? t.oppUnsaveThis(title) : t.oppSaveThis(title)}
      aria-pressed={saved}
      onPress={onPress}
      className={`min-h-[44px] min-w-[44px] flex-row items-center justify-center gap-1.5 rounded-full ${withWords ? "border border-line bg-surface px-3" : ""}`}
    >
      <Bookmark
        size={20}
        color={palette.navy}
        fill={saved ? palette.navy : "transparent"}
        aria-hidden
      />
      {withWords ? (
        <Text className="font-figtree-semibold text-sm text-ink">
          {saved ? t.oppSavedLabel : t.oppSave}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function OpportunityCardView({
  post,
  saved,
  onToggleSave,
}: {
  post: OpportunityCard;
  saved?: boolean;
  onToggleSave?: () => void;
}) {
  const { t, language } = useLanguage();
  const role = roleLine(t, post, language);
  const card = (
    <LinkButton
      href={`/opportunities/${post.id}`}
      label={post.title}
      className="gap-1.5 rounded-card border border-line bg-surface px-5 py-[18px]"
    >
      <View className="flex-row flex-wrap gap-2">
        <Badge text={t[typeLabel[post.type]] as string} />
        {post.featured ? <Badge tone="gold" text={t.oppFeatured} /> : null}
        {post.isMine ? <Badge text={t.oppYours} /> : null}
      </View>
      <Text className="font-figtree-bold text-[16px] text-ink">{post.title}</Text>
      {role ? <Text className="font-figtree text-[14px] text-ink">{role}</Text> : null}
      {post.skillsTotal && post.skillsMatched !== undefined ? (
        <Text className="font-figtree-semibold text-[13px] text-good-text">
          {t.oppSkillsMatch(post.skillsMatched, post.skillsTotal)}
        </Text>
      ) : null}
      <Text className="font-figtree text-[13px] text-ink-2">
        {[posterLine(t, post), placeLine(t, post, language), named(post.sector, language)]
          .filter(Boolean)
          .join(" · ")}
      </Text>
      <Text className="font-figtree-semibold text-[13px] text-ink-2">
        {closesText(t, post, language)}
      </Text>
    </LinkButton>
  );
  if (!onToggleSave) return card;
  return (
    <View className="relative">
      {card}
      <View style={{ position: "absolute", top: 6, right: 6 }}>
        <SaveButton saved={Boolean(saved)} title={post.title} onPress={onToggleSave} />
      </View>
    </View>
  );
}

const pluralLabel: Record<PostKind, TextKey> = {
  job: "oppPluralJob",
  partnership: "oppPluralPartnership",
  collaboration: "oppPluralCollaboration",
  investment: "oppPluralInvestment",
  tender: "oppPluralTender",
  scholarship: "oppPluralScholarship",
};

const DAY_MS = 86_400_000;

/** Whole days from now until a closing date (YYYY-MM-DD, Tanzania). */
const daysUntil = (date: string, now: Date) =>
  Math.floor((new Date(`${date}T23:59:59+03:00`).getTime() - now.getTime()) / DAY_MS);

function postedLine(t: Strings, publishedAt: string, now: Date, language: Language): string {
  const ms = now.getTime() - new Date(publishedAt).getTime();
  const hours = Math.floor(ms / 3_600_000);
  if (hours < 1) return t.oppPostedNow;
  if (hours < 24) return t.oppPostedHours(hours);
  if (hours < 48) return t.oppPostedYesterday;
  const days = Math.floor(ms / DAY_MS);
  if (days < 30) return t.oppPostedDays(days);
  return t.oppPostedOn(formatDate(new Date(publishedAt), language));
}

/** "Posted 2 hours ago · Closes 12 December", with the closing part marked when it is 3 days away or less. */
function WhenLine({ post, now, small }: { post: OpportunityCard; now: Date; small?: boolean }) {
  const { t, language } = useLanguage();
  const left = daysUntil(post.closingAt, now);
  const soon = left <= 3;
  const closes = soon ? t.oppClosesInDays(left) : t.oppCloses(closingDay(post.closingAt, language));
  return (
    <Text className={`font-figtree text-ink-2 ${small ? "text-[12px]" : "text-[13px]"}`}>
      {post.publishedAt ? `${postedLine(t, post.publishedAt, now, language)} · ` : ""}
      <Text className={soon ? "font-figtree-bold text-warn-text" : ""}>{closes}</Text>
    </Text>
  );
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

function PosterMark({ name, size }: { name: string; size: number }) {
  return (
    <View
      aria-hidden
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-full bg-blue-soft"
    >
      <Text className="font-figtree-extrabold text-[15px] text-info-text">{initialsOf(name)}</Text>
    </View>
  );
}

/** The post's skills; the ones the member has are ticked. */
function Badges({ post, withType }: { post: OpportunityCard; withType: boolean }) {
  const { t } = useLanguage();
  if (!withType && !post.featured && !post.isMine) return null;
  return (
    <View className="flex-row flex-wrap gap-2">
      {withType ? <Badge text={t[typeLabel[post.type]] as string} /> : null}
      {post.featured ? <Badge tone="gold" text={t.oppFeatured} /> : null}
      {post.isMine ? <Badge text={t.oppYours} /> : null}
    </View>
  );
}

const kindIcon: Record<ListingType, typeof Briefcase> = {
  job: Briefcase,
  tender: Store,
  partnership: Users,
  collaboration: BookOpen,
  investment: CircleDollarSign,
  scholarship: GraduationCap,
};

/** S16 on a computer, as on the canvas board Opp-List: one post as its own card. */
function OpportunityTile({
  post,
  saved,
  onToggleSave,
  now,
}: {
  post: OpportunityCard;
  saved: boolean;
  onToggleSave: () => void;
  now: Date;
}) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const Icon = kindIcon[post.type];
  const place = placeLine(t, post, language);
  const left = daysUntil(post.closingAt, now);
  const soon = left <= 3;
  const closes = post.scholarship?.rolling
    ? t.oppRolling
    : soon
      ? t.oppClosesInDays(left)
      : t.oppClosesShort(formatShortDate(new Date(`${post.closingAt}T12:00:00+03:00`), language));
  const mine = post.skillsMine ?? [];
  return (
    <View className="flex-row gap-4 rounded-card border border-line bg-surface px-5 py-[18px]">
      <LinkButton
        href={`/opportunities/${post.id}`}
        label={post.title}
        className="min-w-0 flex-1 flex-row gap-4"
      >
        <View className="h-11 w-11 items-center justify-center rounded-[12px] bg-blue-soft">
          <Icon size={20} color={palette.navy} aria-hidden />
        </View>
        <View className="min-w-0 flex-1 gap-1.5">
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="rounded-full bg-blue-soft px-2.5 py-1 font-figtree-bold text-[12px] text-navy">
              {t[typeLabel[post.type]] as string}
            </Text>
            {post.featured ? (
              <Text className="rounded-full bg-warn-soft px-2.5 py-1 font-figtree-bold text-[12px] text-warn-text">
                {t.oppFeatured}
              </Text>
            ) : null}
            {post.isMine ? (
              <Text className="rounded-full bg-blue-soft px-2.5 py-1 font-figtree-bold text-[12px] text-navy">
                {t.oppYours}
              </Text>
            ) : null}
            <Text className="font-figtree-bold text-[16px] text-ink">{post.title}</Text>
          </View>
          <View className="flex-row flex-wrap items-center gap-2">
            <Text className="font-figtree text-[13px] text-ink">{posterLine(t, post)}</Text>
            {post.posterVerified ? <BusinessBadge /> : null}
          </View>
          {post.scholarship ? (
            <Text className="font-figtree-semibold text-[13px] text-ink">
              {roleLine(t, post, language)}
            </Text>
          ) : null}
          <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
            {place ? (
              <View className="flex-row items-center gap-1">
                <MapPin size={13} color={palette.ink2} aria-hidden />
                <Text className="font-figtree text-[13px] text-ink-2">{place}</Text>
              </View>
            ) : null}
            <View className="flex-row items-center gap-1">
              <Clock size={13} color={palette.ink2} aria-hidden />
              <Text
                className={`text-[13px] ${soon ? "font-figtree-bold text-warn-text" : "font-figtree text-ink-2"}`}
              >
                {closes}
              </Text>
            </View>
          </View>
          {post.reasons?.length ? (
            post.reasons.map((r) => (
              <View key={r.code} className="flex-row items-center gap-1.5">
                <Check size={14} color={palette.good} aria-hidden />
                <Text className="font-figtree text-[13px] text-good-text">{reasonText(t, r)}</Text>
              </View>
            ))
          ) : mine.length || (post.skillsTotal && post.skillsMatched) ? (
            <View className="flex-row items-center gap-1.5">
              <Check size={14} color={palette.good} aria-hidden />
              <Text className="font-figtree text-[13px] text-good-text">
                {mine.length
                  ? t.oppMatchesSkills(mine.join(", "))
                  : t.oppSkillsMatch(post.skillsMatched ?? 0, post.skillsTotal ?? 0)}
              </Text>
            </View>
          ) : null}
          {post.type === "tender" && !post.publicSource ? (
            <View className="flex-row items-center gap-1.5">
              <Lock size={13} color={palette.ink} aria-hidden />
              <Text className="font-figtree text-[13px] text-ink">{t.oppVerifyToRespond}</Text>
            </View>
          ) : null}
        </View>
        <ChevronRight size={18} color={palette.ink} aria-hidden />
      </LinkButton>
      <View className="h-11 w-11 items-center justify-center rounded-full border border-line-2">
        <SaveButton saved={saved} title={post.title} onPress={onToggleSave} />
      </View>
    </View>
  );
}

type Choices = { value: string; label: string }[];

/** The filter fields for the phone's sheet. */
function SheetFilters({
  filters,
  onChange,
  regions,
  sectors,
  fields,
}: {
  filters: OpportunityFilters;
  onChange: (next: OpportunityFilters) => void;
  regions: Choices;
  sectors: Choices;
  fields: Choices;
}) {
  const { t } = useLanguage();
  const any = { value: "", label: t.anyOption };
  const set = (change: Partial<OpportunityFilters>) => onChange({ ...filters, ...change });
  return (
    <View className="gap-3">
      <Chips
        label={t.fieldType}
        options={[
          { value: "all", label: t.oppAll },
          ...KINDS.map((k) => ({ value: k, label: t[typeLabel[k]] as string })),
        ]}
        value={filters.kind ?? "all"}
        onChange={(k) => onChange(withKind(filters, k))}
      />
      {filters.kind === "scholarship" ? (
        <>
          <ChoiceList
            label={t.plLevel}
            options={[any, ...levelChoices(t)]}
            value={filters.level ?? ""}
            onChange={(l) => set({ level: (l || undefined) as ScholarshipLevel | undefined })}
          />
          <ChoiceList
            label={t.plFieldOfStudy}
            options={[any, ...fields]}
            value={filters.field ?? ""}
            onChange={(field) => set({ field: field || undefined })}
          />
        </>
      ) : (
        <>
          <ChoiceList
            label={t.region}
            options={[any, ...regions]}
            value={filters.region ?? ""}
            onChange={(region) => set({ region: region || undefined })}
          />
          <ChoiceList
            label={t.filterSector}
            options={[any, ...sectors]}
            value={filters.sector ?? ""}
            onChange={(sector) => set({ sector: sector || undefined })}
          />
        </>
      )}
      {filters.kind === undefined || filters.kind === "job" ? (
        <ChoiceList
          label={t.fieldEmployment}
          options={[any, ...employmentChoices(t)]}
          value={filters.employment ?? ""}
          onChange={(e) => set({ employment: (e || undefined) as EmploymentType | undefined })}
        />
      ) : null}
      <ChoiceList
        label={t.oppPosted}
        options={postedChoices(t)}
        value={filters.postedWithin ? String(filters.postedWithin) : ""}
        onChange={(d) => set({ postedWithin: d ? Number(d) : undefined })}
      />
    </View>
  );
}

const levelChoices = (t: Strings) =>
  scholarshipLevels.map((l) => ({ value: l, label: t[levelLabel[l]] as string }));

const employmentChoices = (t: Strings) =>
  employmentTypes.map((e) => ({ value: e, label: t[employmentLabel[e]] as string }));

const postedChoices = (t: Strings) => [
  { value: "", label: t.oppPostedAny },
  ...POSTED_WITHIN.map((d) => ({ value: String(d), label: t.oppPostedWithin(d) })),
];

const labelOf = (options: Choices, value: string | undefined) =>
  value ? (options.find((o) => o.value === value)?.label ?? null) : null;

/** The computer's filter row: Type, Region, Sector, Employment (jobs only), Posted and Clear all. */
function FilterRow({
  filters,
  apply,
  regions,
  sectors,
  fields,
  boxed,
}: {
  filters: OpportunityFilters;
  apply: (next: OpportunityFilters) => void;
  regions: Choices;
  sectors: Choices;
  fields: Choices;
  /** The canvas filter card: labelled boxes in a white card. */
  boxed?: boolean;
}) {
  const { t } = useLanguage();
  const [menu, setMenu] = useState<string | null>(null);
  const toggle = (key: string) => setMenu((m) => (m === key ? null : key));
  const set = (change: Partial<OpportunityFilters>) => {
    setMenu(null);
    apply({ ...filters, ...change });
  };
  const any = { value: "", label: t.anyOption };
  const on = [
    filters.kind,
    filters.region,
    filters.sector,
    filters.employment,
    filters.postedWithin,
    filters.level,
    filters.field,
  ].some((v) => v !== undefined);
  const Wrap = boxed ? FilterCard : FilterBar;
  if (filters.kind === "scholarship")
    return (
      <Wrap>
        <FilterMenu
          label={t.plLevel}
          value={labelOf(levelChoices(t), filters.level)}
          boxed={boxed}
          open={menu === "level"}
          onToggle={() => toggle("level")}
        >
          <FilterOptions
            options={[any, ...levelChoices(t)]}
            value={filters.level ?? ""}
            onChange={(l) => set({ level: (l || undefined) as ScholarshipLevel | undefined })}
          />
        </FilterMenu>
        <FilterMenu
          label={t.plFieldOfStudy}
          value={labelOf(fields, filters.field)}
          boxed={boxed}
          open={menu === "field"}
          onToggle={() => toggle("field")}
        >
          <FilterOptions
            options={[any, ...fields]}
            value={filters.field ?? ""}
            onChange={(field) => set({ field: field || undefined })}
          />
        </FilterMenu>
        {on ? (
          <ClearAll
            onPress={() => {
              setMenu(null);
              apply({});
            }}
          />
        ) : null}
      </Wrap>
    );
  return (
    <Wrap>
      <FilterMenu
        label={boxed ? t.filterLocation : t.region}
        value={labelOf(regions, filters.region)}
        placeholder={t.anyRegion}
        boxed={boxed}
        open={menu === "region"}
        onToggle={() => toggle("region")}
      >
        <FilterOptions
          options={[any, ...regions]}
          value={filters.region ?? ""}
          onChange={(region) => set({ region: region || undefined })}
        />
      </FilterMenu>
      <FilterMenu
        label={t.filterSector}
        value={labelOf(sectors, filters.sector)}
        boxed={boxed}
        open={menu === "sector"}
        onToggle={() => toggle("sector")}
      >
        <FilterOptions
          options={[any, ...sectors]}
          value={filters.sector ?? ""}
          onChange={(sector) => set({ sector: sector || undefined })}
        />
      </FilterMenu>
      {filters.kind === undefined || filters.kind === "job" ? (
        <FilterMenu
          label={t.fieldEmployment}
          value={labelOf(employmentChoices(t), filters.employment)}
          boxed={boxed}
          open={menu === "employment"}
          onToggle={() => toggle("employment")}
        >
          <FilterOptions
            options={[any, ...employmentChoices(t)]}
            value={filters.employment ?? ""}
            onChange={(e) => set({ employment: (e || undefined) as EmploymentType | undefined })}
          />
        </FilterMenu>
      ) : null}
      <FilterMenu
        label={t.oppPosted}
        value={labelOf(postedChoices(t).slice(1), filters.postedWithin?.toString())}
        placeholder={t.anyTime}
        boxed={boxed}
        open={menu === "posted"}
        onToggle={() => toggle("posted")}
      >
        <FilterOptions
          options={postedChoices(t)}
          value={filters.postedWithin ? String(filters.postedWithin) : ""}
          onChange={(d) => set({ postedWithin: d ? Number(d) : undefined })}
        />
      </FilterMenu>
      {on ? (
        <ClearAll
          onPress={() => {
            setMenu(null);
            apply({});
          }}
        />
      ) : null}
    </Wrap>
  );
}

/** The type of post as a row of pills, as on the canvas (U03): All, Jobs, Partnerships and the rest. */
function TypePills({
  filters,
  apply,
}: {
  filters: OpportunityFilters;
  apply: (next: OpportunityFilters) => void;
}) {
  const { t } = useLanguage();
  return (
    <Chips
      hideLabel
      label={t.fieldType}
      options={[
        { value: "all", label: t.oppAll },
        ...KINDS.map((k) => ({ value: k as string, label: t[pluralLabel[k]] as string })),
      ]}
      value={filters.kind ?? "all"}
      onChange={(k) => apply(withKind(filters, k))}
    />
  );
}

function AddSkillsLink() {
  const { t } = useLanguage();
  return (
    <LinkButton href="/profile/edit" label={t.oppAddSkills} className="min-h-[40px] justify-center">
      <Text className="font-figtree-bold text-sm text-blue">{t.oppAddSkills}</Text>
    </LinkButton>
  );
}

/** S16: published open posts, featured first, 20 at a time, with search and filters (O02). */
export function OpportunitiesList({
  api,
  alerts,
  canPost,
  now = new Date(),
}: {
  api: OpportunityBrowseApi;
  alerts?: JobAlertsApi;
  /** O14: whether this member may post (Level 3, posting not paused). The server checks again. */
  canPost?: () => Promise<boolean>;
  now?: Date;
}) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const saved = useSavedPosts(api);
  const act = useAct();
  const poster = useCachedLoad(["can-post"], () =>
    canPost ? canPost().catch(() => false) : Promise.resolve(false),
  );
  const session = { forSession: true };
  const sectorsLoad = useCachedLoad(
    ["sectors", language],
    () => api.sectors(language).catch(() => []),
    0,
    session,
  );
  const fieldsLoad = useCachedLoad(
    ["fields-of-study", language],
    () => api.fieldsOfStudy(language).catch(() => []),
    0,
    session,
  );
  const regionsLoad = useCachedLoad(
    ["regions", language],
    () => api.regions(language).catch(() => []),
    0,
    session,
  );
  const sorted = (loaded: typeof sectorsLoad) =>
    loaded.state === "ready"
      ? [...loaded.value].sort((a, b) => a.label.localeCompare(b.label))
      : [];
  const regions = sorted(regionsLoad);
  const sectors = sorted(sectorsLoad);
  const fields = fieldsLoad.state === "ready" ? fieldsLoad.value : [];
  const [filters, setFilters] = useState<OpportunityFilters>({});
  const [draft, setDraft] = useState<OpportunityFilters>({});
  const [typed, setTyped] = useState("");
  const phone = usePhone();
  const [run, setRun] = useState(0);
  const skillCount = useCachedLoad(["my-skill-count"], () => api.mySkillCount().catch(() => 0));
  const [chosen, setChosen] = useState<"best" | "newest" | null>(null);
  const ready = skillCount.state !== "loading";
  const hasSkills = skillCount.state === "ready" && skillCount.value > 0;
  const best = (chosen ?? (hasSkills ? "best" : "newest")) === "best";
  const first = useCachedLoad(
    ["opportunities", filters, best],
    () => api.list(filters, 0, best),
    run,
    {
      enabled: ready,
    },
  );
  const [more, setMore] = useState<OpportunityCard[]>([]);
  const [page, setPage] = useState(1);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);

  const reset = () => {
    setMore([]);
    setPage(1);
    setDone(false);
    setMoreFailed(false);
    setRun((r) => r + 1);
  };

  const apply = (next: OpportunityFilters) => {
    const withWords = { ...next, q: typed.trim() || undefined };
    setFilters(withWords);
    setDraft(withWords);
    reset();
  };

  const search = (q: string) => {
    const next = { ...filters, q: q.trim() || undefined };
    setFilters(next);
    setDraft(next);
    reset();
  };

  const loadMore = async () => {
    setBusy(true);
    setMoreFailed(false);
    try {
      const next = await api.list(filters, page, best);
      setMore((m) => [...m, ...next]);
      setPage((p) => p + 1);
      if (next.length < OPPORTUNITY_PAGE) setDone(true);
    } catch {
      setMoreFailed(true);
    }
    setBusy(false);
  };

  const filterCount = [
    filters.kind,
    filters.region,
    filters.sector,
    filters.employment,
    filters.postedWithin,
  ].filter((v) => v !== undefined).length;
  const filtered = filterCount > 0 || Boolean(filters.q);
  const noSkills = skillCount.state === "ready" && !hasSkills;
  const kinds = filters.kind ? (t[pluralLabel[filters.kind]] as string) : null;
  const regionName = labelOf(regions, filters.region);
  const withType = filters.kind === undefined;

  const postButton =
    poster.state === "ready" && poster.value ? (
      phone ? (
        <LinkButton
          href="/opportunities/new"
          label={t.actionPostOpportunity}
          className="h-11 w-11 items-center justify-center rounded-full bg-blue"
        >
          <Plus size={22} color={palette.blueInk} aria-hidden />
        </LinkButton>
      ) : (
        <LinkButton
          href="/opportunities/new"
          label={t.actionPostOpportunity}
          className="min-h-[44px] items-center justify-center rounded-full bg-blue px-[18px]"
        >
          <Text className="font-figtree-bold text-[15px] text-blue-ink">
            {t.actionPostOpportunity}
          </Text>
        </LinkButton>
      )
    ) : null;

  const tabs = (
    <View className="flex-row items-end gap-5 border-b border-line">
      <View role="tablist" aria-label={t.oppSortBy} className="flex-row gap-5">
        {(["best", "newest"] as const).map((tab) => {
          const on = (tab === "best") === best;
          return (
            <Pressable
              key={tab}
              role="tab"
              aria-selected={on}
              onPress={() => {
                setChosen(tab);
                reset();
              }}
              className={`min-h-[44px] justify-center border-b-[3px] px-0.5 ${on ? "border-navy" : "border-transparent"}`}
            >
              <Text
                className={`text-[15px] ${on ? "font-figtree-bold text-ink" : "font-figtree-medium text-ink-2"}`}
              >
                {tab === "best" ? t.oppBestMatches : t.oppNewest}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const searchBox = (
    <SearchBox
      label={t.oppSearchLabel}
      hint={phone ? t.searchButton : t.oppSearchHint}
      value={typed}
      onChange={setTyped}
      onSearch={search}
      round={phone}
    />
  );

  const posts = first.state === "ready" ? [...first.value, ...more] : [];
  const list =
    first.state === "failed" ? (
      <ErrorState message={t.oppLoadFailed} onRetry={() => setRun((r) => r + 1)} />
    ) : first.state === "loading" ? (
      <LoadingRows />
    ) : posts.length === 0 ? (
      filtered ? (
        <EmptyState title={t.oppNoMatchTitle} message={t.oppNoMatchMessage} />
      ) : (
        <EmptyState title={t.oppEmptyTitle} message={t.oppEmptyMessage} />
      )
    ) : (
      <>
        {
          <View className="gap-3">
            {posts.map((post) => (
              <OpportunityTile
                key={post.id}
                post={post}
                saved={saved.isSaved(post.id)}
                onToggleSave={() => act("save", () => saved.toggle(post.id))}
                now={now}
              />
            ))}
          </View>
        }
        {moreFailed ? (
          <ErrorState message={t.oppLoadFailed} onRetry={loadMore} />
        ) : !done && first.state === "ready" && first.value.length === OPPORTUNITY_PAGE ? (
          <View className="items-center">
            <Button secondary label={t.loadMore} disabled={busy} onPress={loadMore} />
          </View>
        ) : null}
      </>
    );

  const listLine = (
    <Text className="font-figtree text-sm text-ink-2">
      {t.oppListLine(kinds, regionName, best)}
    </Text>
  );

  if (phone)
    return (
      <View className="gap-3">
        <View className="flex-row items-start justify-between gap-2">
          <View className="min-w-0 flex-1 gap-1">
            <Text
              role="heading"
              aria-level={1}
              className="font-figtree-extrabold text-[24px] leading-[28px] text-navy"
            >
              {t.navOpportunities}
            </Text>
            <Text className="font-figtree text-[13px] text-ink-2">{t.oppSubtitleShort}</Text>
          </View>
          {postButton}
        </View>
        <View className="flex-row flex-wrap gap-2">
          <LinkButton
            href="/opportunities/saved"
            label={t.savedCount(saved.count)}
            className="min-h-[44px] flex-row items-center gap-1.5 rounded-full border border-line-2 bg-surface px-4"
          >
            <Bookmark size={16} color={palette.navy} aria-hidden />
            <Text className="font-figtree-semibold text-[14px] text-navy">
              {t.savedCount(saved.count)}
            </Text>
          </LinkButton>
          <LinkButton
            href="/opportunities/responses"
            label={t.respMineTitle}
            className="min-h-[44px] items-center justify-center rounded-full border border-line-2 bg-surface px-4"
          >
            <Text className="font-figtree-semibold text-[14px] text-navy">{t.respMineTitle}</Text>
          </LinkButton>
          <LinkButton
            href="/opportunities/mine"
            label={t.myPostsTitle}
            className="min-h-[44px] items-center justify-center rounded-full border border-line-2 bg-surface px-4"
          >
            <Text className="font-figtree-semibold text-[14px] text-navy">{t.myPostsTitle}</Text>
          </LinkButton>
        </View>
        <View className="flex-row items-center gap-2">
          {searchBox}
          <FilterSheet
            count={filterCount}
            onApply={() => apply(draft)}
            onClear={() => {
              setDraft({});
              apply({});
            }}
          >
            <SheetFilters
              filters={draft}
              onChange={setDraft}
              regions={regions}
              sectors={sectors}
              fields={fields}
            />
          </FilterSheet>
        </View>
        <LinkButton
          href="/opportunities/scan"
          label={t.scanTitle}
          className="min-h-[52px] flex-row items-center justify-center gap-2 rounded-[18px] bg-navy px-4"
        >
          <ScanSearch size={18} color={palette.navyInk} aria-hidden />
          <Text className="font-figtree-bold text-[15px] text-white">{t.scanTitle}</Text>
        </LinkButton>
        {tabs}
        {noSkills ? (
          <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-card bg-blue-soft px-4 py-3">
            <Text className="flex-1 font-figtree text-sm text-ink">{t.oppAddSkillsForMatches}</Text>
            <AddSkillsLink />
          </View>
        ) : null}
        {listLine}
        {list}
        {alerts ? (
          <View className="rounded-card border border-line bg-surface px-5 py-3">
            <AlertSwitch api={alerts} filters={filters} />
          </View>
        ) : null}
      </View>
    );

  const pill =
    "min-h-[48px] flex-row items-center justify-center gap-2 rounded-full border border-line-2 bg-surface px-5";
  return (
    <View className="gap-5">
      <View className="flex-row flex-wrap items-start justify-between gap-4">
        <View className="min-w-0 flex-1 basis-[420px] gap-1.5">
          <Text
            role="heading"
            aria-level={1}
            className="font-figtree-extrabold text-[32px] leading-[37px] text-navy"
          >
            {t.navOpportunities}
          </Text>
          <Text className="font-figtree text-[15px] leading-[22px] text-ink-2">
            {t.oppSubtitle}
          </Text>
        </View>
        <View className="flex-row flex-wrap items-center gap-3">
          <LinkButton
            href="/opportunities/saved"
            label={t.savedCount(saved.count)}
            className={pill}
          >
            <Bookmark size={18} color={palette.navy} aria-hidden />
            <Text className="font-figtree-semibold text-[14px] text-navy">
              {t.savedCount(saved.count)}
            </Text>
          </LinkButton>
          <LinkButton href="/opportunities/responses" label={t.respMineTitle} className={pill}>
            <Text className="font-figtree-semibold text-[14px] text-navy">{t.respMineTitle}</Text>
          </LinkButton>
          <LinkButton href="/opportunities/mine" label={t.myPostsTitle} className={pill}>
            <Text className="font-figtree-semibold text-[14px] text-navy">{t.myPostsTitle}</Text>
          </LinkButton>
          {postButton}
        </View>
      </View>
      <View className="flex-row">{searchBox}</View>
      <TypePills filters={filters} apply={apply} />
      <View className="flex-row flex-wrap items-start gap-4">
        <View className="min-w-0 flex-1 basis-[600px] gap-3">
          <FilterRow
            filters={filters}
            apply={apply}
            regions={regions}
            sectors={sectors}
            fields={fields}
            boxed
          />
          {alerts ? (
            <View className="rounded-card border border-line bg-surface px-5 py-3">
              <AlertSwitch api={alerts} filters={filters} />
            </View>
          ) : null}
          <View className="flex-row flex-wrap items-end justify-between gap-3">
            {listLine}
            {tabs}
          </View>
          {phone ? null : list}
        </View>
        <View className="w-[448px] max-w-full gap-4">
          <View className="gap-3 rounded-card bg-navy px-5 py-5">
            <View className="flex-row items-center gap-2">
              <ScanSearch size={20} color={palette.navyInk} aria-hidden />
              <Text
                role="heading"
                aria-level={2}
                className="font-figtree-bold text-[18px] text-white"
              >
                {t.scanTitle}
              </Text>
            </View>
            <Text className="font-figtree text-[14px] leading-[21px] text-white">
              {t.oppScanCardText}
            </Text>
            <LinkButton
              href="/opportunities/scan"
              label={t.oppScanNow}
              className="min-h-[48px] items-center justify-center self-start rounded-full bg-blue-soft px-5"
            >
              <Text className="font-figtree-semibold text-[15px] text-navy">{t.oppScanNow}</Text>
            </LinkButton>
            {noSkills ? (
              <View className="flex-row flex-wrap items-center gap-x-2">
                <Text className="font-figtree text-[12px] text-navy-ink">
                  {t.oppAddSkillsForMatches}
                </Text>
                <LinkButton
                  href="/profile/edit"
                  label={t.oppAddSkills}
                  className="min-h-[32px] justify-center"
                >
                  <Text className="font-figtree-bold text-[12px] text-white underline">
                    {t.oppAddSkills}
                  </Text>
                </LinkButton>
              </View>
            ) : null}
          </View>
          {filters.kind === "tender" ? (
            <View className="gap-2.5 rounded-card bg-warn-soft px-5 py-[18px]">
              <View className="flex-row items-center gap-2">
                <Lock size={16} color={palette.warnText} aria-hidden />
                <Text
                  role="heading"
                  aria-level={2}
                  className="font-figtree-bold text-[16px] text-warn-text"
                >
                  {t.oppTendersNeedBusiness}
                </Text>
              </View>
              <Text className="font-figtree text-[14px] leading-[21px] text-ink">
                {t.oppTendersNeedBusinessText}
              </Text>
              <LinkButton
                href="/business"
                label={t.verifyBusinessLink}
                className="min-h-[40px] items-center justify-center rounded-full bg-navy px-5"
              >
                <Text className="font-figtree-semibold text-[14px] text-white">
                  {t.verifyBusinessLink}
                </Text>
              </LinkButton>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View className="gap-0.5">
      <Text className="font-figtree text-[13px] text-ink-2">{label}</Text>
      <Text className="font-figtree-semibold text-[15px] text-ink">{value}</Text>
    </View>
  );
}

const shillings = (n: number) => `TZS ${n.toLocaleString("en-US")}`;

function TenderRow({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View className="gap-0.5 border-t border-line pt-3">
      <Text className="font-figtree-bold text-[12px] text-ink-2">{label}</Text>
      <Text className="font-figtree text-[15px] leading-[22px] text-ink">{value}</Text>
    </View>
  );
}

function TenderSection({
  api,
  tender,
  closingAt,
  head,
  extra,
}: {
  api: OpportunityBrowseApi;
  tender: TenderDetails;
  closingAt: string;
  /** On a phone the card opens with the chips and the poster, as on the canvas. */
  head?: React.ReactNode;
  extra?: [string, string | null][];
}) {
  const { t, language } = useLanguage();
  const [linkFailed, setLinkFailed] = useState(false);
  const open = async () => {
    const link = tender.documentPath ? await api.documentLink(tender.documentPath) : null;
    if (!link) return setLinkFailed(true);
    setLinkFailed(false);
    await Linking.openURL(link);
  };
  const closes = tender.closingTime
    ? t.oppTenderClosesAt(closingDay(closingAt, language), tender.closingTime.slice(0, 5))
    : closingDay(closingAt, language);
  return (
    <View className="gap-3 rounded-card border border-line bg-surface px-5 py-[18px]">
      <Text role="heading" aria-level={2} className="font-figtree-bold text-[17px] text-ink">
        {head ? (t[typeLabel.tender] as string) : t.oppTenderTitle}
      </Text>
      {head ?? null}
      <TenderRow label={t.oppTenderIssuer} value={tender.issuingOrg} />
      <TenderRow label={t.oppTenderReference} value={tender.referenceNo} />
      <TenderRow label={t.oppTenderScope} value={tender.scope} />
      <TenderRow label={t.oppTenderEligibility} value={tender.eligibility} />
      <TenderRow
        label={t.oppTenderDocuments}
        value={tender.requiredDocuments.length ? tender.requiredDocuments.join(", ") : null}
      />
      <TenderRow label={t.oppTenderCloses} value={closes} />
      <TenderRow
        label={t.oppTenderValue}
        value={tender.estimatedValue !== null ? shillings(tender.estimatedValue) : null}
      />
      {(extra ?? []).map(([label, value]) => (
        <TenderRow key={label} label={label} value={value} />
      ))}
      {tender.documentPath ? (
        <Pressable
          role="link"
          aria-label={t.oppTenderDocument}
          onPress={open}
          className="min-h-[44px] justify-center"
        >
          <Text className="font-figtree-semibold text-sm text-blue">{t.oppTenderDocument}</Text>
        </Pressable>
      ) : null}
      <Message text={linkFailed ? t.oppTenderDocumentFailed : null} />
    </View>
  );
}

/** S17: one post. Closed and expired posts are read-only; hidden or reported ones come back empty (O02). */
/** O21: a public listing is applied for on the advertiser's site; nothing comes back through the app. */
function OfficialSearch({ text }: { text: string }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const [copied, setCopied] = useState(false);
  return (
    <View className="gap-1.5 rounded-xl bg-surface-2 px-3 py-2.5">
      <Text className="font-figtree text-[13px] leading-5 text-ink-2">{t.oppOfficialSearch}</Text>
      <View className="flex-row items-center gap-3">
        <Text selectable className="flex-1 font-figtree-semibold text-[14px] leading-5 text-ink">
          {text}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copied ? t.oppCopied : t.oppCopy}
          onPress={() => {
            void copyText(text).then(() => setCopied(true));
          }}
          className="flex-row items-center gap-1.5 rounded-lg px-2 py-1.5"
        >
          {copied ? (
            <Check size={16} color={palette.navy} />
          ) : (
            <Copy size={16} color={palette.navy} />
          )}
          <Text className="font-figtree-semibold text-[13px] text-navy">
            {copied ? t.oppCopied : t.oppCopy}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function OfficialApply({ url, search }: { url: string | null; search: string | null }) {
  const { t } = useLanguage();
  const act = useAct();
  return (
    <View className="gap-2">
      <Button
        label={t.oppApplyOfficial}
        onPress={() =>
          act("apply", () => {
            if (url) void Linking.openURL(url);
          })
        }
      />
      <Text className="font-figtree text-[13px] leading-5 text-ink-2">
        {t.oppApplyOfficialNote}
      </Text>
      {search ? <OfficialSearch text={search} /> : null}
    </View>
  );
}

export function OpportunityDetailScreen({
  api,
  id,
  respond,
  mySkills,
}: {
  api: OpportunityBrowseApi;
  id: string;
  respond?: (post: OpportunityDetail) => React.ReactNode;
  mySkills?: MySkillsApi;
}) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const phone = usePhone();
  const saved = useSavedPosts(api);
  const act = useAct();
  const [attempt, setAttempt] = useState(0);
  const loaded = useLoad(async () => {
    const post = await api.detail(id);
    const tender = post?.type === "tender" ? await api.tender(id) : null;
    return { post, tender };
  }, attempt);

  if (loaded.state === "failed")
    return <ErrorState message={t.oppLoadFailed} onRetry={() => setAttempt((a) => a + 1)} />;
  if (loaded.state === "loading") return <LoadingRows />;
  const { post, tender } = loaded.value;
  if (!post)
    return (
      <EmptyState
        title={t.oppNotFoundTitle}
        message={t.oppNotFoundMessage}
        action={{ label: t.oppBack, href: "/opportunities" }}
      />
    );

  const role = roleLine(t, post, language);
  const action = post.publicSource ? (
    post.readOnly ? null : (
      <OfficialApply url={post.officialUrl ?? null} search={post.officialSearch ?? null} />
    )
  ) : !post.isMine && !post.readOnly && respond ? (
    respond(post)
  ) : null;
  const feeLine = post.publicSource
    ? (post.feeNote ?? t.oppPublicFeeUnknown)
    : post.type === "tender"
      ? t.oppNoFeeNoteTender
      : t.oppNoFeeNote;
  const save = (
    <SaveButton
      withWords
      saved={saved.isSaved(post.id)}
      title={post.title}
      onPress={() => act("save", () => saved.toggle(post.id))}
    />
  );
  const yourSkills =
    mySkills && !post.isMine && post.skills.length > 0 ? (
      <YourSkillsForPost skills={post.skills} api={mySkills} />
    ) : null;

  if (!phone) {
    const place = placeLine(t, post, language);
    return (
      <View className="gap-4">
        <LinkButton
          href="/opportunities"
          label={t.oppBackLink}
          className="min-h-[36px] flex-row items-center gap-1.5 self-start"
        >
          <ChevronLeft size={16} color={palette.navy} aria-hidden />
          <Text className="font-figtree-semibold text-[15px] text-navy underline">
            {t.oppBackLink}
          </Text>
        </LinkButton>
        <View className="flex-row items-start gap-4">
          <View className="min-w-0 flex-1 gap-4">
            <View className="gap-3 rounded-card border border-line bg-surface px-6 py-6">
              <View className="flex-row flex-wrap items-center gap-2">
                <Text className="rounded-full bg-blue-soft px-2.5 py-1 font-figtree-bold text-[12px] text-navy">
                  {t[typeLabel[post.type]] as string}
                </Text>
                {post.employmentType ? (
                  <Text className="rounded-full bg-surface-2 px-2.5 py-1 font-figtree-bold text-[12px] text-ink">
                    {t[employmentLabel[post.employmentType]] as string}
                  </Text>
                ) : null}
                {post.sector ? (
                  <Text className="rounded-full bg-surface-2 px-2.5 py-1 font-figtree-bold text-[12px] text-ink">
                    {named(post.sector, language)}
                  </Text>
                ) : null}
                {post.featured ? (
                  <Text className="rounded-full bg-warn-soft px-2.5 py-1 font-figtree-bold text-[12px] text-warn-text">
                    {t.oppFeatured}
                  </Text>
                ) : null}
              </View>
              <Text
                role="heading"
                aria-level={1}
                className="font-figtree-extrabold text-[32px] leading-[37px] text-navy"
              >
                {post.title}
              </Text>
              <Text className="font-figtree text-[13px] text-ink">{posterLine(t, post)}</Text>
              <View className="flex-row flex-wrap items-center gap-x-4 gap-y-1">
                {place ? (
                  <View className="flex-row items-center gap-1.5">
                    <MapPin size={14} color={palette.ink2} aria-hidden />
                    <Text className="font-figtree text-[14px] text-ink-2">{place}</Text>
                  </View>
                ) : null}
                <View className="flex-row items-center gap-1.5">
                  <Clock size={14} color={palette.ink2} aria-hidden />
                  <Text className="font-figtree text-[14px] text-ink-2">
                    {closesText(t, post, language)}
                  </Text>
                </View>
              </View>
              {post.readOnly ? <Message tone="info" text={t.oppReadOnly} /> : null}
              <Text className="font-figtree text-[16px] leading-[26px] text-ink">
                {post.description}
              </Text>
              {role ? <Text className="font-figtree text-[14px] text-ink-2">{role}</Text> : null}
              {post.scholarship ? (
                <View className="gap-3 rounded-card border border-line bg-surface px-5 py-[18px]">
                  <Fact label={t.plWhoCanApply} value={post.scholarship.whoCanApply} />
                  <Fact label={t.plPays} value={post.scholarship.pays} />
                  <Fact
                    label={t.fieldClosing}
                    value={
                      post.scholarship.rolling ? t.oppRolling : closingDay(post.closingAt, language)
                    }
                  />
                </View>
              ) : null}
              {post.skills.length ? (
                <View className="gap-2">
                  <Text className="font-figtree-bold text-[14px] text-ink">
                    {t.oppSkillsWanted}
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {post.skills.map((skill) => (
                      <Text
                        key={skill}
                        className="rounded-full border border-line-2 bg-surface px-3 py-1 font-figtree text-[13px] text-ink"
                      >
                        {skill}
                      </Text>
                    ))}
                  </View>
                </View>
              ) : null}
              {yourSkills}
            </View>
            {tender ? <TenderSection api={api} tender={tender} closingAt={post.closingAt} /> : null}
          </View>
          <View className="w-[536px] max-w-full gap-4">
            {action}
            {post.isMine ? (
              <LinkButton
                href="/opportunities/mine"
                label={t.oppYourPost}
                className="min-h-[44px] items-center justify-center rounded-full border border-line-2 bg-surface px-5"
              >
                <Text className="font-figtree-semibold text-[14px] text-navy">{t.oppYourPost}</Text>
              </LinkButton>
            ) : (
              <View className="items-start">{save}</View>
            )}
            <View className="flex-row items-start gap-2 px-1">
              <ShieldCheck size={14} color={palette.ink2} aria-hidden />
              <Text className="flex-1 font-figtree text-[13px] leading-5 text-ink-2">
                {feeLine}
              </Text>
            </View>
            {post.isMine ? null : (
              <View className="items-start">
                <ReportLink
                  target={{ type: "opportunity", id: post.id }}
                  memberId={post.posterId ?? ""}
                />
              </View>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <InPhoneBand
        back={{ label: t.oppBack, href: "/opportunities" }}
        title={post.title}
        subtitle={posterLine(t, post)}
      />
      {tender ? (
        <>
          {post.isMine ? null : <View className="items-start">{save}</View>}
          {post.readOnly ? <Message tone="info" text={t.oppReadOnly} /> : null}
          <TenderSection
            api={api}
            tender={tender}
            closingAt={post.closingAt}
            head={
              <View className="gap-2">
                <View className="flex-row flex-wrap gap-1.5">
                  <Badge text={t[typeLabel[post.type]] as string} />
                  <Badge
                    tone="gold"
                    text={t.oppCloses(
                      tender.closingTime
                        ? t.oppTenderClosesAt(
                            closingDay(post.closingAt, language),
                            tender.closingTime.slice(0, 5),
                          )
                        : closingDay(post.closingAt, language),
                    )}
                  />
                  {post.featured ? <Badge tone="gold" text={t.oppFeatured} /> : null}
                </View>
                <Text className="font-figtree text-[14px] text-ink">{posterLine(t, post)}</Text>
              </View>
            }
            extra={[
              [t.oppPlaceLabel, placeLine(t, post, language)],
              [t.filterSector, named(post.sector, language)],
            ]}
          />
          <Text className="font-figtree text-[15px] leading-6 text-ink">{post.description}</Text>
        </>
      ) : (
        <>
          <View className="flex-row flex-wrap items-center gap-2">
            <Badge text={t[typeLabel[post.type]] as string} />
            {post.featured ? <Badge tone="gold" text={t.oppFeatured} /> : null}
            {post.isMine ? null : <View className="ml-auto">{save}</View>}
          </View>
          {post.readOnly ? <Message tone="info" text={t.oppReadOnly} /> : null}
          <Text className="font-figtree text-[15px] leading-6 text-ink">{post.description}</Text>
          <View className="gap-3 rounded-card border border-line bg-surface px-5 py-[18px]">
            <Fact label={post.scholarship ? t.oppStudyLabel : t.oppRoleLabel} value={role} />
            <Fact label={t.oppPlaceLabel} value={placeLine(t, post, language)} />
            <Fact label={t.filterSector} value={named(post.sector, language)} />
            <Fact label={t.fieldSkills} value={post.skills.join(", ") || null} />
            <Fact label={t.plPays} value={post.scholarship?.pays ?? null} />
            <Fact label={t.plWhoCanApply} value={post.scholarship?.whoCanApply ?? null} />
            <Fact
              label={t.fieldClosing}
              value={
                post.scholarship?.rolling ? t.oppRolling : closingDay(post.closingAt, language)
              }
            />
          </View>
        </>
      )}
      {yourSkills}
      {tender ? action : null}
      {post.isMine ? (
        <LinkButton
          href="/opportunities/mine"
          label={t.oppYourPost}
          className="min-h-[40px] justify-center"
        >
          <Text className="font-figtree-semibold text-sm text-blue">{t.oppYourPost}</Text>
        </LinkButton>
      ) : (
        <View className="items-start">
          <ReportLink
            target={{ type: "opportunity", id: post.id }}
            memberId={post.posterId ?? ""}
          />
        </View>
      )}
      <Text className="font-figtree text-[13px] leading-5 text-ink-2">{feeLine}</Text>
      {action && !tender ? (
        <View
          style={stickToBottom}
          className="-mx-5 -mb-4 border-t border-line bg-surface px-5 pb-4 pt-3"
        >
          {action}
        </View>
      ) : null}
    </View>
  );
}

/** O10: the member's saved posts. A closed post says so; one that is gone can only be removed. */
export function SavedOpportunities({
  api,
  now = new Date(),
}: {
  api: OpportunityBrowseApi;
  now?: Date;
}) {
  const { t, language } = useLanguage();
  const phone = usePhone();
  const [attempt, setAttempt] = useState(0);
  const loaded = useLoad(() => api.saved(), attempt);
  const [removed, setRemoved] = useState<Set<string>>(new Set());

  const remove = async (id: string) => {
    if (await api.setSaved(id, false).catch(() => false)) setRemoved((r) => new Set(r).add(id));
  };
  const shown = loaded.state === "ready" ? loaded.value.filter((s) => !removed.has(s.id)) : [];

  return (
    <View className="w-full max-w-[1200px] gap-5 self-center">
      <PageHeader
        back={{ label: t.navOpportunities, href: "/opportunities" }}
        title={t.savedTitle}
        subtitle={t.savedSubtitle}
      />
      {loaded.state === "failed" ? (
        <ErrorState message={t.savedLoadFailed} onRetry={() => setAttempt((a) => a + 1)} />
      ) : loaded.state === "loading" ? (
        <LoadingRows />
      ) : shown.length === 0 ? (
        <EmptyState
          title={t.savedEmpty}
          message={t.savedEmptyHint}
          action={{ label: t.navOpportunities, href: "/opportunities" }}
        />
      ) : (
        <View className={phone ? "gap-3" : "flex-row flex-wrap gap-4"}>
          {shown.map((s) => {
            const post = s.card;
            const box = phone ? "" : "w-[31%] min-w-[260px] flex-grow";
            if (!post)
              return (
                <View
                  key={s.id}
                  className={`gap-3 rounded-card border border-line bg-surface px-5 py-[18px] ${box}`}
                >
                  <Text className="font-figtree text-[14px] text-ink-2">{t.savedGone}</Text>
                  <Button secondary label={t.savedRemove} onPress={() => remove(s.id)} />
                </View>
              );
            const left = daysUntil(post.closingAt, now);
            const soon = s.open && left <= 3;
            const closes = !s.open
              ? t.savedClosed
              : soon
                ? t.oppClosesInDays(left)
                : t.oppClosesShort(
                    formatShortDate(new Date(`${post.closingAt}T12:00:00+03:00`), language),
                  );
            return (
              <View
                key={s.id}
                className={`flex-row gap-3 rounded-card border border-line bg-surface px-5 py-[18px] ${box}`}
              >
                <LinkButton
                  href={`/opportunities/${post.id}`}
                  label={post.title}
                  className="min-w-0 flex-1 gap-2"
                >
                  <View className="flex-row flex-wrap gap-1.5">
                    <Text className="rounded-full bg-blue-soft px-2.5 py-1 font-figtree-bold text-[12px] text-navy">
                      {t[typeLabel[post.type]] as string}
                    </Text>
                    <Text
                      className={`rounded-full px-2.5 py-1 font-figtree-bold text-[12px] ${soon ? "bg-warn-soft text-warn-text" : "bg-surface-2 text-ink-2"}`}
                    >
                      {closes}
                    </Text>
                  </View>
                  <Text className="font-figtree-bold text-[17px] text-ink">{post.title}</Text>
                  <Text className="font-figtree text-[14px] text-ink-2">
                    {[posterLine(t, post), placeLine(t, post, language)]
                      .filter(Boolean)
                      .join(" · ")}
                  </Text>
                </LinkButton>
                <View className="h-11 w-11 items-center justify-center rounded-full bg-blue-soft">
                  <SaveButton saved title={post.title} onPress={() => remove(s.id)} />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
