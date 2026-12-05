import { formatDate, IDEA_STAGES, type IdeaStage, type Strings } from "@kingdom-connect/shared";
import { useState } from "react";
import { Text, View } from "react-native";
import {
  LATEST_TABS,
  type DashboardWidgetsApi,
  type LatestItem,
  type LatestTab,
} from "../lib/dashboard-widgets";
import BookOpen from "lucide-react-native/icons/book-open";
import Briefcase from "lucide-react-native/icons/briefcase";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CircleDollarSign from "lucide-react-native/icons/circle-dollar-sign";
import Lightbulb from "lucide-react-native/icons/lightbulb";
import Star from "lucide-react-native/icons/star";
import Store from "lucide-react-native/icons/store";
import Users from "lucide-react-native/icons/users";
import { useLanguage } from "../lib/language";
import { usePalette } from "./palette";
import { usePhone } from "./sheet";
import type { MemberNewsApi } from "../lib/news";
import type { PostKind } from "../lib/opportunity-browse";
import { useCachedLoad } from "../lib/cache";
import { Chips } from "./form";
import { stageLabel } from "./ideas";
import { LinkButton } from "./link-button";
import { closingDay } from "./opportunities";
import { typeLabel } from "./opportunity-form";
import { Section } from "./profile";
import { EmptyState, ErrorState, LoadingRows } from "./states";

const tabLabel = (t: Strings, tab: LatestTab): string =>
  ({
    all: t.oppAll,
    jobs: t.latestJobs,
    training: t.navTraining,
    tenders: t.latestTenders,
    investments: t.latestInvestments,
    ideas: t.navIdeas,
  })[tab];

export const hrefOf = (item: LatestItem) =>
  item.kind === "opportunity"
    ? `/opportunities/${item.id}`
    : item.kind === "training"
      ? `/training/${item.id}`
      : `/ideas/${item.id}`;

export function kindLine(t: Strings, item: LatestItem): string {
  if (item.kind === "opportunity" && item.subtype)
    return t[typeLabel[item.subtype as PostKind] ?? "navOpportunities"] as string;
  if (item.kind === "training")
    return `${t.navTraining} · ${item.subtype === "online" ? t.trainingOnline : t.trainingInPerson}`;
  if (item.kind === "idea" && (IDEA_STAGES as readonly string[]).includes(item.subtype ?? ""))
    return `${t.latestIdea} · ${stageLabel(t, item.subtype as IdeaStage)}`;
  return item.kind === "idea" ? t.latestIdea : t.navTraining;
}

function ItemLink({ href, title, line }: { href: string; title: string; line: string }) {
  return (
    <LinkButton href={href} label={title} className="gap-0.5 border-t border-line py-3">
      <Text className="font-figtree-semibold text-[15px] text-ink">{title}</Text>
      <Text className="font-figtree text-[13px] text-ink-2">{line}</Text>
    </LinkButton>
  );
}

const itemIcon = (item: LatestItem) =>
  item.kind === "training"
    ? BookOpen
    : item.kind === "idea"
      ? Lightbulb
      : item.subtype === "tender"
        ? Store
        : item.subtype === "investment"
          ? CircleDollarSign
          : item.subtype === "job"
            ? Briefcase
            : Users;

/** A Latest row as on the canvas: an icon tile, the kind chip and title, then where and when. */
function LatestRow({ item, href, line }: { item: LatestItem; href: string; line: string }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const Icon = itemIcon(item);
  const chip = kindLine(t, item).split(" · ")[0];
  return (
    <LinkButton href={href} label={item.title} className="flex-row gap-3 border-t border-line py-3">
      <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-blue-soft">
        <Icon size={18} color={palette.navy} aria-hidden />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text className="rounded-full bg-blue-soft px-2.5 py-0.5 font-figtree-bold text-[12px] text-navy">
            {chip}
          </Text>
          <Text className="font-figtree-bold text-[15px] text-ink">{item.title}</Text>
        </View>
        <Text className="font-figtree text-[13px] text-ink-2">{line}</Text>
      </View>
      <ChevronRight size={18} color={palette.ink} aria-hidden />
    </LinkButton>
  );
}

/** S08: the newest open items, by tab, with featured posts first on All (D01, O05). */
export function LatestItems({
  api,
  withFeatured = true,
  previewLimit = 3,
}: {
  api: DashboardWidgetsApi;
  withFeatured?: boolean;
  previewLimit?: number;
}) {
  const { t, language } = useLanguage();
  const phone = usePhone();
  const [tab, setTab] = useState<LatestTab>("all");
  const [attempt, setAttempt] = useState(0);
  const loaded = useCachedLoad(
    ["latest", tab, previewLimit],
    () => api.latest(tab, previewLimit),
    attempt,
  );
  const featured = useCachedLoad(["featured", withFeatured], () =>
    withFeatured ? api.featured().catch(() => []) : Promise.resolve([]),
  );
  const pinned = tab === "all" && featured.state === "ready" ? featured.value : [];
  const pinnedIds = new Set(pinned.map((p) => p.id));
  const choose = (next: LatestTab) => setTab(next);
  return (
    <Section
      title={t.latestTitle}
      homeEmpty={loaded.state === "ready" && loaded.value.length === 0 && pinned.length === 0}
      action={{ label: t.homeSeeAll, href: "/opportunities" }}
    >
      <Chips
        hideLabel
        horizontal={phone}
        label={t.latestShow}
        options={LATEST_TABS.map((k) => ({ value: k, label: tabLabel(t, k) }))}
        value={tab}
        onChange={(k) => choose(k as LatestTab)}
      />
      {loaded.state === "failed" ? (
        <ErrorState message={t.widgetLoadFailed} onRetry={() => setAttempt((a) => a + 1)} />
      ) : loaded.state === "loading" ? (
        <LoadingRows rows={2} />
      ) : loaded.value.length === 0 && pinned.length === 0 ? (
        <EmptyState compact title={t.latestEmpty} message={t.latestEmptyHint} />
      ) : (
        <View className={phone ? "gap-3" : ""}>
          {pinned.map((p) => (
            <ItemLink
              key={`featured-${p.id}`}
              href={`/opportunities/${p.id}`}
              title={p.title}
              line={[
                t.featuredTag,
                t[typeLabel[p.type]] as string,
                p.posterName,
                t.oppCloses(closingDay(p.closingAt, language)),
              ].join(" · ")}
            />
          ))}
          {loaded.value
            .filter((item) => !(item.kind === "opportunity" && pinnedIds.has(item.id)))
            .map((item) => (
              <LatestRow
                key={`${item.kind}-${item.id}`}
                href={hrefOf(item)}
                item={item}
                line={[
                  kindLine(t, item).split(" · ").slice(1).join(" · ") || null,
                  item.sector ? (language === "sw" ? item.sector.sw : item.sector.en) : null,
                  item.publishedAt ? formatDate(item.publishedAt, language) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              />
            ))}
        </View>
      )}
    </Section>
  );
}

/** S08 on the combined canvas (U01): up to 5 featured opportunities in a section of their own. No counts. */
export function FeaturedList({ api }: { api: DashboardWidgetsApi }) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const phone = usePhone();
  const loaded = useCachedLoad(["featured", true], () => api.featured().catch(() => []));
  if (loaded.state !== "ready" || loaded.value.length === 0) return null;
  return (
    <Section title={t.featuredTitle}>
      <View className={phone ? "gap-3" : "flex-row flex-wrap gap-3"}>
        {loaded.value.slice(0, 3).map((p) => (
          <LinkButton
            key={p.id}
            href={`/opportunities/${p.id}`}
            label={p.title}
            className={`kc-card-link gap-1 rounded-[14px] border border-line bg-surface-2 p-3.5 ${phone ? "" : "min-w-[180px] flex-1"}`}
          >
            <View className="flex-row items-center gap-1.5">
              <Star size={13} color={palette.warnText} aria-hidden />
              <Text className="font-figtree-bold text-[12px] text-warn-text">
                {`${t.featuredTag} · ${t[typeLabel[p.type]] as string}`}
              </Text>
            </View>
            <Text className="font-figtree-bold text-[15px] text-ink">{p.title}</Text>
            <Text className="font-figtree text-[13px] text-ink-2">
              {[p.posterName, t.oppCloses(closingDay(p.closingAt, language))].join(" · ")}
            </Text>
          </LinkButton>
        ))}
      </View>
    </Section>
  );
}

/** S08: the newest news, pinned first, with a link to all of it (D01, T04). */
export function NewsPreview({ api }: { api: MemberNewsApi }) {
  const { t, language } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const loaded = useCachedLoad(["news", "preview"], () => api.list(), attempt);
  return (
    <Section
      title={t.newsTitle}
      homeEmpty={loaded.state === "ready" && loaded.value.length === 0}
      action={{ label: t.newsAll, href: "/news" }}
    >
      {loaded.state === "failed" ? (
        <ErrorState message={t.widgetLoadFailed} onRetry={() => setAttempt((a) => a + 1)} />
      ) : loaded.state === "loading" ? (
        <LoadingRows rows={2} />
      ) : loaded.value.length === 0 ? (
        <EmptyState compact title={t.newsEmptyWidget} message={t.newsEmptyWidgetHint} />
      ) : (
        <View>
          {loaded.value.slice(0, 3).map((n) => (
            <ItemLink
              key={n.id}
              href="/news"
              title={n.title}
              line={formatDate(new Date(n.publishedAt), language)}
            />
          ))}
        </View>
      )}
    </Section>
  );
}
