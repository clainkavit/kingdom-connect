import Award from "lucide-react-native/icons/award";
import Clock from "lucide-react-native/icons/clock";
import MapPin from "lucide-react-native/icons/map-pin";
import UserPlus from "lucide-react-native/icons/user-plus";
import { usePalette } from "./palette";
import type { Language, Strings, TextKey } from "@kingdom-connect/shared";
import { useState } from "react";
import { Animated, Pressable, Text, useWindowDimensions, View } from "react-native";
import {
  noBusinessFilters,
  noFilters,
  type BusinessCard,
  type BusinessFilters,
  type BusinessLevel,
  type DirectoryApi,
  type DirectoryCard,
  type DirectoryFilters,
  type ResultPage,
} from "../lib/directory";
import { useCachedLoad } from "../lib/cache";
import { useLanguage } from "../lib/language";
import type { Option } from "../lib/registration";
import { Button, ChoiceList, Field } from "./form";
import {
  ClearAll,
  FilterBar,
  FilterCard,
  FilterMenu,
  FilterOptions,
  SearchBox,
  TextFilter,
} from "./filter-menu";
import { EnterOnChange, usePop, useSlidingThumb } from "./motion";
import { FilterSheet, usePhone } from "./filter-sheet";
import { LinkButton } from "./link-button";
import { Avatar } from "./profile";
import { ScreenTitle } from "./screens";
import { EmptyState, ErrorState, LoadingRows } from "./states";

type Relation = DirectoryCard["relation"];

/** Connect, or where the two members stand, sized for a card ("wide") or a phone row. */
function RelationAction({ card, wide }: { card: DirectoryCard; wide: boolean }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const relation: Relation = card.relation;
  const shape = wide
    ? "min-h-[48px] w-full items-center justify-center rounded-xl"
    : "min-h-[48px] items-center justify-center rounded-xl px-3.5";
  const text = wide ? "text-sm" : "text-[13px]";
  if (relation === "none" || relation === "received") {
    const label = relation === "none" ? t.connect : t.respondInConnections;
    return (
      <LinkButton
        href={relation === "none" ? `/profile/${card.memberId}?connect=1` : "/connections"}
        label={label}
        className={`${shape} flex-row gap-1.5 border border-line-2 bg-surface`}
      >
        {relation === "none" ? <UserPlus size={15} color={palette.navy} aria-hidden /> : null}
        <Text className={`font-figtree-semibold ${text} text-navy`}>
          {wide || relation === "none" ? label : t.answerShort}
        </Text>
      </LinkButton>
    );
  }
  const sent = relation === "sent";
  return (
    <View
      className={`${shape} flex-row gap-1.5 ${sent ? "border border-line-2 bg-surface" : "bg-good-soft"} ${wide ? "" : "py-1.5"}`}
    >
      {sent ? <Clock size={15} color={palette.navy} aria-hidden /> : null}
      <Text className={`font-figtree-semibold ${text} ${sent ? "text-navy" : "text-good-text"}`}>
        {sent ? (wide ? t.requestSent : t.sentShort) : t.connected}
      </Text>
    </View>
  );
}

const placeLine = (card: DirectoryCard) =>
  [card.headline, card.location].filter(Boolean).join(" · ");

/** A member on a computer: photo, name, what they do and where, top skills, and Connect. */
/** The canvas card badge (U02): a member whose business is verified at Level 2 or 3. */
export function BusinessBadge() {
  const { t } = useLanguage();
  const palette = usePalette();
  return (
    <View className="flex-row items-center gap-1 self-start rounded-full bg-warn-soft px-2.5 py-1">
      <Award size={12} color={palette.warnText} aria-hidden />
      <Text className="font-figtree-bold text-[12px] text-warn-text">{t.badgeBusiness}</Text>
    </View>
  );
}

export function DirectoryCardView({ card, fill }: { card: DirectoryCard; fill?: boolean }) {
  const palette = usePalette();
  return (
    <View
      className={`kc-people-card ${fill ? "flex-1 " : ""}gap-3 rounded-card border border-line bg-surface p-[18px]`}
    >
      <LinkButton
        href={`/profile/${card.memberId}`}
        label={[card.fullName, card.headline].filter(Boolean).join(", ")}
        className="flex-row items-center gap-3"
      >
        <Avatar name={card.fullName} url={card.photoUrl} size={56} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text className="kc-people-card-name font-figtree-bold text-[16px] text-navy">
            {card.fullName}
          </Text>
          {card.headline ? (
            <Text numberOfLines={1} className="font-figtree text-[13px] text-ink-2">
              {card.headline}
            </Text>
          ) : null}
        </View>
      </LinkButton>
      {card.location ? (
        <View className="flex-row items-center gap-1.5">
          <MapPin size={13} color={palette.ink2} aria-hidden />
          <Text className="font-figtree text-[13px] text-ink">{card.location}</Text>
        </View>
      ) : null}
      {card.topSkills.length ? (
        <View className="flex-row flex-wrap gap-1.5">
          {card.topSkills.map((skill) => (
            <View
              key={skill}
              className="rounded-full border border-line-2 bg-surface px-2.5 py-0.5"
            >
              <Text className="font-figtree text-[12px] text-ink">{skill}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {card.business ? <BusinessBadge /> : null}
      <View className="mt-auto border-t border-line pt-3">
        <RelationAction card={card} wide />
      </View>
    </View>
  );
}

const sizeLabel: Record<BusinessCard["size"], TextKey> = {
  micro: "sizeMicro",
  small: "sizeSmall",
  medium: "sizeMedium",
  large: "sizeLarge",
};

function BusinessCardView({ card, fill }: { card: BusinessCard; fill?: boolean }) {
  const { t } = useLanguage();
  return (
    <View
      className={`kc-people-card ${fill ? "flex-1 " : ""}gap-3 rounded-card border border-line bg-surface px-5 py-[18px]`}
    >
      <LinkButton
        href={`/profile/${card.memberId}`}
        label={[card.name, card.ownerName].filter(Boolean).join(", ")}
        className="flex-row items-center gap-3"
      >
        <Avatar name={card.name} url={null} size={52} />
        <View className="flex-1 gap-0.5">
          <Text className="kc-people-card-name font-figtree-bold text-base text-ink">
            {card.name}
          </Text>
          <Text className="font-figtree text-[13px] text-ink-2">
            {[card.sector, t[sizeLabel[card.size]] as string].join(" · ")}
          </Text>
          {card.location ? (
            <Text className="font-figtree text-[13px] text-ink-2">{card.location}</Text>
          ) : null}
        </View>
      </LinkButton>
      {card.description ? (
        <Text className="font-figtree text-sm text-ink">{card.description}</Text>
      ) : null}
      <View className="flex-row flex-wrap items-center gap-2">
        <View className="rounded-full bg-good-soft px-2.5 py-1">
          <Text className="font-figtree-semibold text-xs text-good-text">
            {card.level === 3 ? t.optionPoster : t.badgeBusiness}
          </Text>
        </View>
        {card.ownerName ? (
          <Text className="font-figtree text-[13px] text-ink-2">{t.ownedBy(card.ownerName)}</Text>
        ) : null}
      </View>
    </View>
  );
}

type Results<C> = ResultPage<C> & { page: number };

/** A list that never changes in a session (regions, sectors, districts), fetched once. */
function useLookup(
  key: readonly unknown[],
  load: () => Promise<Option[]>,
  enabled = true,
): Option[] {
  const loaded = useCachedLoad(key, () => load().catch(() => []), 0, {
    forSession: true,
    enabled,
  });
  return loaded.state === "ready" ? loaded.value : [];
}

/** The applied filters, the loaded pages and Load more, shared by both tabs. */
function useSearch<F, C>(
  name: string,
  search: (filters: F, page: number, language: Language) => Promise<ResultPage<C>>,
  initial: F,
  keyOf: (card: C) => string,
) {
  const { language } = useLanguage();
  const [applied, setApplied] = useState<F>(initial);
  const [attempt, setAttempt] = useState(0);
  const [extended, setExtended] = useState<Results<C> | null>(null);
  const [moreFailed, setMoreFailed] = useState(false);
  const first = useCachedLoad(
    [name, applied, language],
    async (): Promise<Results<C>> => ({ ...(await search(applied, 0, language)), page: 0 }),
    attempt,
  );
  const results = extended ?? (first.state === "ready" ? first.value : null);
  const failed = moreFailed || first.state === "failed";

  const run = (filters: F) => {
    setMoreFailed(false);
    setExtended(null);
    setApplied(filters);
    setAttempt((a) => a + 1);
  };

  const loadMore = async () => {
    if (!results) return;
    const next = results.page + 1;
    const page = await search(applied, next, language).catch(() => null);
    if (!page) return setMoreFailed(true);
    const seen = new Set(results.cards.map(keyOf));
    const fresh = page.cards.filter((c) => !seen.has(keyOf(c)));
    setExtended({ cards: [...results.cards, ...fresh], more: page.more, page: next });
  };

  return { applied, results, failed, run, loadMore };
}

/** How many of the directory's filters are on; the search words are not a filter. */
function activeFilters(f: DirectoryFilters): number {
  return [f.profession, f.skill, f.sector, f.region, f.district, f.studying].filter(
    (v) => v !== null && v !== "",
  ).length;
}

const WIDE = 1280;

/** One column on a phone, three on a computer, four on a wide screen (the canvas board). */
function useColumns(): number {
  const phone = usePhone();
  const { width } = useWindowDimensions();
  if (phone) return 1;
  return width >= WIDE ? 4 : 3;
}

function ResultList<C>({
  failed,
  results,
  emptyTitle,
  onRetry,
  onMore,
  render,
  row,
  sections,
  footer,
}: {
  failed: boolean;
  results: Results<C> | null;
  emptyTitle: string;
  onRetry: () => void;
  onMore: () => void;
  render: (card: C, fill: boolean) => React.ReactNode;
  row?: (card: C, last: boolean) => React.ReactNode;
  sections?: (cards: C[]) => Section<C>[];
  footer?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const columns = useColumns();
  if (failed) return <ErrorState message={t.directoryLoadFailed} onRetry={onRetry} />;
  if (!results) return <LoadingRows />;
  if (results.cards.length === 0)
    return <EmptyState title={emptyTitle} message={t.noResultsMessage} />;
  const grid = (cards: C[]) => {
    if (columns === 1 && row)
      return (
        <View className="overflow-hidden rounded-[14px] border border-line bg-surface">
          {cards.map((card, i) => row(card, i === cards.length - 1))}
        </View>
      );
    if (columns === 1) return cards.map((card) => render(card, false));
    const rows: C[][] = [];
    for (let i = 0; i < cards.length; i += columns) rows.push(cards.slice(i, i + columns));
    return rows.map((row, r) => (
      <View key={r} className="flex-row items-stretch gap-3">
        {Array.from({ length: columns }, (_, i) => (
          <View key={i} className="min-w-0 flex-1">
            {row[i] === undefined ? null : render(row[i], true)}
          </View>
        ))}
      </View>
    ));
  };
  const parts = sections ? sections(results.cards) : [{ title: null, cards: results.cards }];
  return (
    <View className="gap-3">
      {parts.map((part, i) => (
        <View key={i} className="gap-3">
          {part.title ? (
            <Text
              role="heading"
              aria-level={2}
              className={`font-figtree-bold text-ink ${columns === 1 ? "text-sm" : "mt-2 text-lg"}`}
            >
              {part.title}
            </Text>
          ) : null}
          {grid(part.cards)}
        </View>
      ))}
      {results.more ? (
        <View className="items-center">
          <Button secondary label={t.loadMore} onPress={onMore} />
        </View>
      ) : null}
      {footer}
    </View>
  );
}

type Section<C> = { title: string | null; cards: C[] };

/** R25: with no search words, the members in the reader's region under "Near you", then the rest. */
function nearSections(t: Strings, cards: DirectoryCard[]): Section<DirectoryCard>[] {
  const near = cards.filter((c) => c.near);
  if (near.length === 0) return [{ title: null, cards }];
  const rest = cards.filter((c) => !c.near);
  return [
    { title: t.nearYouIn(near[0].near as string), cards: near },
    ...(rest.length ? [{ title: t.moreMembers, cards: rest }] : []),
  ];
}

const levelChoice: Record<string, BusinessLevel | null> = { "": null, "2": 2, "3": 3 };

type FilterChip = { label: string; clear: Partial<DirectoryFilters> } | null;

/** "Showing members who match:" with one chip per filter that is on, each removable (canvas, U02). */
function ActiveFilters({
  chips,
  onClear,
}: {
  chips: FilterChip[];
  onClear: (clear: Partial<DirectoryFilters>) => void;
}) {
  const { t } = useLanguage();
  const on = chips.filter((c): c is NonNullable<FilterChip> => c !== null && c.label !== "");
  if (on.length === 0) return null;
  return (
    <View className="flex-row flex-wrap items-center gap-2">
      <Text className="font-figtree text-sm text-ink-2">{t.peopleShowingMatch}</Text>
      {on.map((chip) => (
        <Pressable
          key={chip.label}
          role="button"
          aria-label={t.removeFilter(chip.label)}
          onPress={() => onClear(chip.clear)}
          className="min-h-[36px] flex-row items-center gap-1.5 rounded-full bg-blue-soft px-3"
        >
          <Text className="font-figtree-semibold text-[13px] text-navy">{chip.label}</Text>
          <Text aria-hidden className="font-figtree-bold text-[13px] text-navy">
            ×
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const nameOf = (options: Option[], id: string | null) =>
  id ? (options.find((o) => o.value === id)?.label ?? null) : null;

/** The search box, at full width on a computer and as a rounded pill beside Filters on a phone. */
function SearchRow({
  label,
  value,
  onChange,
  onSearch,
  children,
}: {
  label: string;
  value: string;
  onChange: (q: string) => void;
  onSearch: (q: string) => void;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const phone = usePhone();
  const box = (
    <SearchBox
      label={label}
      hint={phone ? t.searchTitle : label === t.directorySearch ? t.peopleSearchHint : label}
      value={value}
      onChange={onChange}
      onSearch={onSearch}
      round={phone}
    />
  );
  if (phone)
    return (
      <View className="kc-people-search flex-row items-center gap-2 rounded-xl border border-line bg-surface p-2">
        {box}
        {children}
      </View>
    );
  return (
    <View
      className="kc-people-search gap-3 rounded-xl border border-line bg-surface p-3"
      style={{ zIndex: 20 }}
    >
      <View className="flex-row">{box}</View>
      <FilterCard>{children}</FilterCard>
    </View>
  );
}

function BusinessesPanel({ api }: { api: DirectoryApi }) {
  const { t, language } = useLanguage();
  const phone = usePhone();
  const [draft, setDraft] = useState<BusinessFilters>(noBusinessFilters);
  const [menu, setMenu] = useState<string | null>(null);
  const regions = useLookup(["directory-regions", language], () => api.regions(language));
  const sectors = useLookup(["directory-sectors", language], () => api.sectors(language));
  const { applied, results, failed, run, loadMore } = useSearch(
    "businesses",
    api.searchBusinesses,
    noBusinessFilters,
    (c: BusinessCard) => c.businessId,
  );

  const update = (next: Partial<BusinessFilters>) => setDraft((d) => ({ ...d, ...next }));
  const choices = (options: Option[]) => [{ value: "", label: t.anyOption }, ...options];
  const apply = (next: Partial<BusinessFilters>) => {
    const filters = { ...applied, ...next, q: draft.q };
    setDraft(filters);
    setMenu(null);
    run(filters);
  };
  const toggle = (key: string) => setMenu((m) => (m === key ? null : key));
  const count = [applied.sector, applied.level, applied.region].filter((v) => v !== null).length;
  const levels = [
    { value: "2", label: t.badgeBusiness },
    { value: "3", label: t.optionPoster },
  ];
  const cleared = { ...noBusinessFilters, q: draft.q };

  return (
    <>
      <SearchRow
        label={t.businessSearch}
        value={draft.q}
        onChange={(q) => update({ q })}
        onSearch={(q) => run({ ...applied, q })}
      >
        {phone ? (
          <FilterSheet
            count={count}
            onApply={() => run(draft)}
            onClear={() => {
              setDraft(cleared);
              run(cleared);
            }}
          >
            <ChoiceList
              label={t.filterSector}
              options={choices(sectors)}
              value={draft.sector ?? ""}
              onChange={(sector) => update({ sector: sector || null })}
            />
            <ChoiceList
              label={t.filterLevel}
              options={choices(levels)}
              value={draft.level === null ? "" : String(draft.level)}
              onChange={(v) => update({ level: levelChoice[v] ?? null })}
            />
            <ChoiceList
              label={t.region}
              options={choices(regions)}
              value={draft.region ?? ""}
              onChange={(region) => update({ region: region || null })}
            />
          </FilterSheet>
        ) : (
          <>
            <FilterMenu
              label={t.filterSector}
              value={nameOf(sectors, applied.sector)}
              boxed
              open={menu === "sector"}
              onToggle={() => toggle("sector")}
            >
              <FilterOptions
                options={choices(sectors)}
                value={applied.sector ?? ""}
                onChange={(sector) => apply({ sector: sector || null })}
              />
            </FilterMenu>
            <FilterMenu
              label={t.filterLevel}
              value={nameOf(levels, applied.level === null ? null : String(applied.level))}
              boxed
              open={menu === "level"}
              onToggle={() => toggle("level")}
            >
              <FilterOptions
                options={choices(levels)}
                value={applied.level === null ? "" : String(applied.level)}
                onChange={(v) => apply({ level: levelChoice[v] ?? null })}
              />
            </FilterMenu>
            <FilterMenu
              label={t.region}
              value={nameOf(regions, applied.region)}
              boxed
              open={menu === "region"}
              onToggle={() => toggle("region")}
            >
              <FilterOptions
                options={choices(regions)}
                value={applied.region ?? ""}
                onChange={(region) => apply({ region: region || null })}
              />
            </FilterMenu>
            {count ? <ClearAll onPress={() => apply(cleared)} /> : null}
          </>
        )}
      </SearchRow>
      <ResultList
        failed={failed}
        results={results}
        emptyTitle={t.noBusinessesTitle}
        onRetry={() => run(applied)}
        onMore={loadMore}
        render={(card, fill) => <BusinessCardView key={card.businessId} card={card} fill={fill} />}
      />
    </>
  );
}

function ProfessionalsPanel({
  api,
  initialQuery = "",
}: {
  api: DirectoryApi;
  initialQuery?: string;
}) {
  const { t, language } = useLanguage();
  const phone = usePhone();
  const [draft, setDraft] = useState<DirectoryFilters>({ ...noFilters, q: initialQuery });
  const [menu, setMenu] = useState<string | null>(null);
  const regions = useLookup(["directory-regions", language], () => api.regions(language));
  const sectors = useLookup(["directory-sectors", language], () => api.sectors(language));
  const { applied, results, failed, run, loadMore } = useSearch(
    "people",
    api.search,
    { ...noFilters, q: initialQuery },
    (c: DirectoryCard) => c.memberId,
  );
  const region = phone ? draft.region : applied.region;
  const districts = useLookup(
    ["districts", region, language],
    () => (region ? api.districts(region, language) : Promise.resolve([])),
    Boolean(region),
  );

  const update = (next: Partial<DirectoryFilters>) => setDraft((d) => ({ ...d, ...next }));
  const choices = (options: Option[]) => [{ value: "", label: t.anyOption }, ...options];
  const apply = (next: Partial<DirectoryFilters>) => {
    const filters = { ...applied, ...next, q: draft.q };
    setDraft(filters);
    setMenu(null);
    run(filters);
  };
  const toggle = (key: string) => setMenu((m) => (m === key ? null : key));
  const studying = [
    { value: "yes", label: t.yes },
    { value: "no", label: t.no },
  ];
  const studyingValue = (v: boolean | null) => (v === null ? "" : v ? "yes" : "no");
  const cleared = { ...noFilters, q: draft.q };

  return (
    <>
      <SearchRow
        label={t.directorySearch}
        value={draft.q}
        onChange={(q) => update({ q })}
        onSearch={(q) => run({ ...applied, q })}
      >
        {phone ? (
          <FilterSheet
            count={activeFilters(applied)}
            onApply={() => run(draft)}
            onClear={() => {
              setDraft(cleared);
              run(cleared);
            }}
          >
            <Field
              label={t.filterProfession}
              value={draft.profession}
              onChange={(profession) => update({ profession })}
            />
            <Field
              label={t.filterSkill}
              value={draft.skill}
              onChange={(skill) => update({ skill })}
            />
            <ChoiceList
              label={t.filterSector}
              options={choices(sectors)}
              value={draft.sector ?? ""}
              onChange={(sector) => update({ sector: sector || null })}
            />
            <ChoiceList
              label={t.region}
              options={choices(regions)}
              value={draft.region ?? ""}
              onChange={(r) => update({ region: r || null, district: null })}
            />
            <ChoiceList
              label={t.district}
              options={choices(districts)}
              value={draft.district ?? ""}
              onChange={(district) => update({ district: district || null })}
              disabled={!draft.region}
            />
            <ChoiceList
              label={t.filterStudying}
              options={choices(studying)}
              value={studyingValue(draft.studying)}
              onChange={(v) => update({ studying: v === "" ? null : v === "yes" })}
            />
          </FilterSheet>
        ) : (
          <>
            <FilterMenu
              label={t.region}
              value={nameOf(regions, applied.region)}
              boxed
              open={menu === "region"}
              onToggle={() => toggle("region")}
            >
              <FilterOptions
                options={choices(regions)}
                value={applied.region ?? ""}
                onChange={(r) => apply({ region: r || null, district: null })}
              />
            </FilterMenu>
            {applied.region ? (
              <FilterMenu
                label={t.district}
                value={nameOf(districts, applied.district)}
                boxed
                open={menu === "district"}
                onToggle={() => toggle("district")}
              >
                <FilterOptions
                  options={choices(districts)}
                  value={applied.district ?? ""}
                  onChange={(district) => apply({ district: district || null })}
                />
              </FilterMenu>
            ) : null}
            <FilterMenu
              label={t.filterProfession}
              value={applied.profession || null}
              boxed
              open={menu === "profession"}
              onToggle={() => toggle("profession")}
            >
              <TextFilter
                label={t.filterProfession}
                value={applied.profession}
                onApply={(profession) => apply({ profession })}
              />
            </FilterMenu>
            <FilterMenu
              label={t.filterSkill}
              value={applied.skill || null}
              boxed
              open={menu === "skill"}
              onToggle={() => toggle("skill")}
            >
              <TextFilter
                label={t.filterSkill}
                value={applied.skill}
                onApply={(skill) => apply({ skill })}
              />
            </FilterMenu>
            <FilterMenu
              label={t.filterSector}
              value={nameOf(sectors, applied.sector)}
              boxed
              open={menu === "sector"}
              onToggle={() => toggle("sector")}
            >
              <FilterOptions
                options={choices(sectors)}
                value={applied.sector ?? ""}
                onChange={(sector) => apply({ sector: sector || null })}
              />
            </FilterMenu>
            <FilterMenu
              label={t.filterStudying}
              value={nameOf(studying, studyingValue(applied.studying) || null)}
              boxed
              open={menu === "studying"}
              onToggle={() => toggle("studying")}
            >
              <FilterOptions
                options={choices(studying)}
                value={studyingValue(applied.studying)}
                onChange={(v) => apply({ studying: v === "" ? null : v === "yes" })}
              />
            </FilterMenu>
            {activeFilters(applied) ? <ClearAll onPress={() => apply(cleared)} /> : null}
          </>
        )}
      </SearchRow>
      {!phone ? (
        <ActiveFilters
          chips={[
            applied.profession ? { label: applied.profession, clear: { profession: "" } } : null,
            applied.skill ? { label: applied.skill, clear: { skill: "" } } : null,
            applied.sector
              ? { label: nameOf(sectors, applied.sector) ?? "", clear: { sector: null } }
              : null,
            applied.region
              ? {
                  label: nameOf(regions, applied.region) ?? "",
                  clear: { region: null, district: null },
                }
              : null,
            applied.district
              ? { label: nameOf(districts, applied.district) ?? "", clear: { district: null } }
              : null,
            applied.studying !== null
              ? { label: t.filterStudying, clear: { studying: null } }
              : null,
          ]}
          onClear={(clear) => apply(clear)}
        />
      ) : null}
      <ResultList
        failed={failed}
        results={results}
        emptyTitle={t.noResultsTitle}
        onRetry={() => run(applied)}
        onMore={loadMore}
        render={(card, fill) => <DirectoryCardView key={card.memberId} card={card} fill={fill} />}
        sections={applied.q.trim() ? undefined : (cards) => nearSections(t, cards)}
        footer={
          phone ? (
            <Text className="font-figtree text-[13px] leading-[19px] text-ink-2">
              {t.peoplePrivacyNote}
            </Text>
          ) : null
        }
      />
    </>
  );
}

type Tab = "professionals" | "businesses";

/** Professionals and Businesses: pills on a computer, a two-part switch on a phone. */
function Tabs({ value, onChange }: { value: Tab; onChange: (tab: Tab) => void }) {
  const { t } = useLanguage();
  const phone = usePhone();
  const tabs: { key: Tab; label: string }[] = [
    { key: "professionals", label: t.tabProfessionals },
    { key: "businesses", label: t.tabBusinesses },
  ];
  const index = tabs.findIndex((tab) => tab.key === value);
  const { onSlotLayout, thumbStyle, ready } = useSlidingThumb(index, tabs.length);
  return (
    <View
      role="tablist"
      className="kc-people-tabs relative flex-row rounded-xl border border-line bg-bg p-1"
    >
      <Animated.View aria-hidden pointerEvents="none" style={thumbStyle}>
        <View className="h-full w-full rounded-lg bg-blue" />
      </Animated.View>
      {tabs.map((tab, i) => (
        <SwitchTab
          key={tab.key}
          label={tab.label}
          selected={i === index}
          ownBackground={!ready}
          phone={phone}
          onPress={() => onChange(tab.key)}
          onLayout={onSlotLayout(i)}
        />
      ))}
    </View>
  );
}

function SwitchTab({
  label,
  selected,
  ownBackground,
  phone,
  onPress,
  onLayout,
}: {
  label: string;
  selected: boolean;
  ownBackground: boolean;
  phone: boolean;
  onPress: () => void;
  onLayout: ReturnType<ReturnType<typeof useSlidingThumb>["onSlotLayout"]>;
}) {
  const pop = usePop(selected, { low: 0.92, high: 1.06, lift: 0 });
  const look = `min-h-[48px] min-w-0 items-center justify-center rounded-lg px-2 sm:px-5 ${phone ? "flex-1" : ""} ${selected && ownBackground ? "bg-blue" : ""}`;
  const text = selected ? "font-figtree-bold text-blue-ink" : "font-figtree-semibold text-ink-2";
  return (
    <Pressable
      role="tab"
      aria-selected={selected}
      onPress={onPress}
      onLayout={onLayout}
      className={look}
    >
      <Animated.View style={pop}>
        <Text className={`${phone ? "text-sm" : "text-[15px]"} ${text}`}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/** S10: the Professionals tab (R07) and the Businesses tab (B03). */
export function DirectoryScreen({
  api,
  initialQuery,
}: {
  api: DirectoryApi;
  initialQuery?: string;
}) {
  const { t } = useLanguage();
  const phone = usePhone();
  const [tab, setTab] = useState<Tab>("professionals");
  return (
    <View className="kc-brand-web kc-people gap-4">
      <View className="kc-people-intro gap-4 rounded-card border border-line bg-surface p-4 sm:p-6">
        <View className="flex-row flex-wrap items-center justify-between gap-3">
          <View className="kc-people-intro-copy min-w-[130px] flex-1 gap-1">
            <Text
              role="heading"
              aria-level={1}
              className={`font-figtree-extrabold text-navy ${phone ? "text-[24px] leading-[28px]" : "text-[32px] leading-[37px]"}`}
            >
              {t.navPeople}
            </Text>
            {phone ? null : (
              <Text className="font-figtree text-[15px] text-ink-2">{t.peopleIntro}</Text>
            )}
          </View>
          <LinkButton
            href="/connections"
            label={t.myConnections}
            className="min-h-[48px] items-center justify-center rounded-xl border border-line-2 bg-surface px-4"
          >
            <Text className="font-figtree-semibold text-[14px] text-navy">{t.myConnections}</Text>
          </LinkButton>
        </View>
        <View className={phone ? "" : "items-start"}>
          <Tabs value={tab} onChange={setTab} />
        </View>
      </View>
      <EnterOnChange value={tab} className="gap-4">
        {tab === "professionals" ? (
          <ProfessionalsPanel api={api} initialQuery={initialQuery} />
        ) : (
          <BusinessesPanel api={api} />
        )}
      </EnterOnChange>
    </View>
  );
}
