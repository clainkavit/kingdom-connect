import { formatDate, formatDateTime, POSTER_LEVEL, type TextKey } from "@kingdom-connect/shared";
import { useState } from "react";
import BookOpen from "lucide-react-native/icons/book-open";
import Briefcase from "lucide-react-native/icons/briefcase";
import Calendar from "lucide-react-native/icons/calendar";
import Check from "lucide-react-native/icons/check";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Lightbulb from "lucide-react-native/icons/lightbulb";
import Lock from "lucide-react-native/icons/lock";
import MapPin from "lucide-react-native/icons/map-pin";
import Plus from "lucide-react-native/icons/plus";
import ScanSearch from "lucide-react-native/icons/scan-search";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import Store from "lucide-react-native/icons/store";
import UserPlus from "lucide-react-native/icons/user-plus";
import { Image, Platform, Text, View } from "react-native";
import memberPhoto from "../../assets/brand/joined-hands.jpg";
import { useCachedLoad } from "../lib/cache";
import type { ConnectionsApi, ReceivedRequest, SentRequest } from "../lib/connections";
import type { DashboardApi, MyRegistration, Welcome } from "../lib/dashboard";
import { useLanguage } from "../lib/language";
import type { MyActivity } from "../lib/my-activity";
import type { ScanApi, ScanMatch } from "../lib/scan";
import { PersonRow, ReceivedRequestRow } from "./connections";
import { Message } from "./form";
import { LinkButton } from "./link-button";
import { NextSteps, Section } from "./profile";
import type { ProfileApi } from "../lib/profile";
import { reasonText } from "../lib/scan";
import { EmptyState, ErrorState, LoadingRows, SkeletonBlock } from "./states";
import type { DashboardWidgetsApi } from "../lib/dashboard-widgets";
import type { MemberNewsApi } from "../lib/news";
import type { PeopleYouMayKnowApi } from "../lib/people-you-may-know";
import { FeaturedList, LatestItems, NewsPreview } from "./dashboard-widgets";
import { closingDay } from "./opportunities";
import { typeLabel } from "./opportunity-form";
import { PosterHome } from "./poster-home";
import { usePalette } from "./palette";
import { PeopleYouMayKnow } from "./people-you-may-know";
import { usePhone } from "./sheet";

type QuickAction = {
  key: TextKey;
  href: string;
  minLevel: number;
  posts: boolean;
  icon: typeof Lightbulb;
};

const quickActions: QuickAction[] = [
  {
    key: "actionPostOpportunity",
    href: "/opportunities/new",
    minLevel: POSTER_LEVEL,
    posts: true,
    icon: Plus,
  },
  {
    key: "actionBrowseOpportunities",
    href: "/opportunities",
    minLevel: 1,
    posts: false,
    icon: Briefcase,
  },
  { key: "actionShareIdea", href: "/ideas/new", minLevel: 1, posts: true, icon: Lightbulb },
  { key: "actionScan", href: "/opportunities/scan", minLevel: 1, posts: false, icon: ScanSearch },
  { key: "actionPostTraining", href: "/training", minLevel: 1, posts: true, icon: BookOpen },
];

const categoryLabel: Record<string, TextKey> = {
  professional: "categoryProfessional",
  businessperson: "categoryBusinessperson",
  other: "categoryOther",
};

type DashboardData = {
  welcome: Welcome;
  received: ReceivedRequest[];
  sent: SentRequest[];
  registrations: MyRegistration[];
};

function Chip({ text, tone = "neutral" }: { text: string; tone?: "neutral" | "good" | "gold" }) {
  const palette = usePalette();
  const colours = {
    neutral: "bg-blue-soft text-navy",
    good: "bg-good-soft text-good-text",
    gold: "bg-warn-soft text-warn-text",
  }[tone];
  return (
    <View
      className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 ${colours.split(" ")[0]}`}
    >
      {tone === "good" ? <ShieldCheck size={12} color={palette.good} aria-hidden /> : null}
      <Text className={`font-figtree-bold text-[12px] ${colours.split(" ")[1]}`}>{text}</Text>
    </View>
  );
}

function RegistrationRow({ item }: { item: MyRegistration }) {
  const { t, language } = useLanguage();
  const href = item.kind === "training" ? `/training/${item.id}` : `/events/${item.id}`;
  const when = item.startsAt
    ? formatDateTime(new Date(item.startsAt), language)
    : t.trainingSelfPaced;
  const state =
    item.status === "waitlisted" && item.waitlistPosition
      ? t.eventsWaitlisted(item.waitlistPosition)
      : item.kind === "training"
        ? t.trainingRegistered
        : t.eventsRegistered;
  return (
    <LinkButton
      href={href}
      label={item.title}
      className="min-h-[52px] gap-0.5 rounded-card border border-line bg-surface px-4 py-3"
    >
      <Text className="font-figtree-semibold text-[15px] text-ink">{item.title}</Text>
      <Text className="font-figtree text-[13px] text-ink-2">
        {item.kind === "training" ? t.myActivityTraining : t.myActivityEvent} · {when} · {state}
      </Text>
    </LinkButton>
  );
}

/** Date, place, greeting and membership badges. */
function HomeHeader({ welcome, today }: { welcome: Welcome; today: Date }) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const phone = usePhone();
  const place = [welcome.district, welcome.region]
    .filter((p) => p !== null)
    .map((p) => p[language])
    .join(", ");
  const first = welcome.fullName.trim().split(/\s+/)[0] ?? "";
  const badges = (
    <View className="flex-row flex-wrap gap-2">
      <Chip tone="good" text={t.homeVerifiedMember} />
      {welcome.categories
        .filter((c) => categoryLabel[c])
        .map((c) => (
          <Chip key={c} text={t[categoryLabel[c]!] as string} />
        ))}
      {welcome.level >= POSTER_LEVEL ? <Chip tone="gold" text={t.homePosterBadge} /> : null}
    </View>
  );
  return (
    <View className="kc-home-spotlight min-w-0 overflow-hidden rounded-card border border-line bg-surface">
      <View className="kc-home-greeting min-w-0 items-start gap-3 p-5">
        <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <Text className="font-figtree-medium text-[13px] text-ink-2">
            {formatDate(today, language)}
          </Text>
          {place ? (
            <View className="flex-row items-center gap-1">
              <MapPin size={14} color={palette.ink2} aria-hidden />
              <Text className="font-figtree-medium text-[13px] text-ink-2">{place}</Text>
            </View>
          ) : null}
        </View>
        <Text
          role="heading"
          aria-level={1}
          className="kc-home-title font-figtree-extrabold text-[28px] text-navy"
        >
          {t.homeGreeting(first, today.getHours())}
        </Text>
        {badges}
        {welcome.postingPaused ? (
          <Text className="font-figtree text-sm text-ink-2">{t.postingPausedNote}</Text>
        ) : null}
        <HomeActions welcome={welcome} primary />
      </View>
      {phone ? null : (
        <View aria-hidden className="kc-home-spotlight-picture hidden">
          <Image
            source={memberPhoto}
            resizeMode="cover"
            style={{ width: "100%", height: "100%" }}
          />
        </View>
      )}
    </View>
  );
}

function HomeActions({ welcome, primary }: { welcome: Welcome; primary: boolean }) {
  const { t } = useLanguage();
  const palette = usePalette();
  const actions = quickActions.filter(
    (a) => welcome.level >= a.minLevel && !(a.posts && welcome.postingPaused),
  );
  const primaryAction =
    actions.find((a) => a.key === "actionPostOpportunity") ??
    actions.find((a) => a.key === "actionBrowseOpportunities");
  const visibleActions = actions.filter((a) => (a === primaryAction) === primary);
  return (
    <View
      className={
        primary ? "items-start" : "kc-home-quick-actions flex-row flex-wrap items-center gap-2.5"
      }
    >
      {visibleActions.map((a) => {
        const Icon = a.icon;
        return (
          <LinkButton
            key={a.href}
            href={a.href}
            label={t[a.key] as string}
            className={`kc-home-action min-h-[48px] max-w-full flex-row items-center gap-2 rounded-xl px-4 ${primary ? "bg-blue text-blue-ink" : "border border-line bg-surface text-blue"}`}
          >
            <Icon
              size={18}
              color={
                Platform.OS === "web" ? "currentColor" : primary ? palette.blueInk : palette.blue
              }
              aria-hidden
            />
            <Text
              className={`min-w-0 shrink font-figtree-semibold text-[14px] ${primary ? "text-blue-ink" : "text-navy"}`}
            >
              {t[a.key] as string}
            </Text>
          </LinkButton>
        );
      })}
      {!primary && !welcome.postingPaused && welcome.level < POSTER_LEVEL ? (
        <LinkButton
          href="/business"
          label={t.verifyBusinessLink}
          className="kc-home-verify-shortcut min-h-[48px] max-w-full flex-row items-center gap-2 rounded-xl px-3"
        >
          <Lock size={16} color={palette.warnText} aria-hidden />
          <Text className="min-w-0 shrink font-figtree-semibold text-[14px] text-warn-text">
            {t.upgradeToPost}
          </Text>
        </LinkButton>
      ) : null}
    </View>
  );
}

function MatchRow({ match }: { match: ScanMatch }) {
  const { t, language } = useLanguage();
  const palette = usePalette();
  const Icon = match.type === "tender" ? Store : Briefcase;
  const place = [match.district, match.region]
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => (language === "sw" ? p.sw : p.en))
    .join(", ");
  return (
    <LinkButton
      href={`/opportunities/${match.id}`}
      label={match.title}
      className="flex-row gap-3 border-t border-line pt-3"
    >
      <View className="h-10 w-10 items-center justify-center rounded-[12px] bg-blue-soft">
        <Icon size={18} color={palette.navy} aria-hidden />
      </View>
      <View className="min-w-0 flex-1 gap-1">
        <Text className="font-figtree-bold text-[15px] text-ink">
          {t[typeLabel[match.type]] as string} · {match.title}
        </Text>
        <Text className="font-figtree text-[13px] text-ink-2">
          {[place || null, t.oppCloses(closingDay(match.closingAt, language))]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {match.reasons
          .filter((reason) => reason.code !== "skills")
          .map((r, i) => (
            <View key={i} className="flex-row items-center gap-1.5">
              <Check size={13} color={palette.good} aria-hidden />
              <Text className="font-figtree text-[13px] text-good-text">{reasonText(t, r)}</Text>
            </View>
          ))}
      </View>
      <ChevronRight size={18} color={palette.ink} aria-hidden />
    </LinkButton>
  );
}

/** Jobs for your skills and Tenders for your business, side by side, both from Scan (O07). */
function HomeMatches({ scan, business }: { scan: ScanApi; business: boolean }) {
  const { t } = useLanguage();
  const phone = usePhone();
  const loaded = useCachedLoad(["home", "matches"], () =>
    scan.matches().catch(() => [] as ScanMatch[]),
  );
  if (loaded.state !== "ready") return null;
  const jobs = loaded.value.filter((m) => m.type === "job").slice(0, 3);
  const tenders = loaded.value.filter((m) => m.type === "tender").slice(0, 3);
  return (
    <View className="gap-4">
      <View className="min-w-0 flex-1">
        <Section
          title={t.jobsForSkillsTitle}
          homeEmpty={!business && jobs.length === 0}
          action={{ label: t.scanForMore, href: "/opportunities/scan" }}
        >
          {phone || jobs.length > 0 ? (
            <Text className="font-figtree text-[13px] text-ink-2">{t.jobsForSkillsWhy}</Text>
          ) : null}
          {jobs.length ? (
            jobs.map((m) => <MatchRow key={m.id} match={m} />)
          ) : (
            <Text className="font-figtree text-sm text-ink-2">{t.homeMatchesEmpty}</Text>
          )}
        </Section>
      </View>
      {business ? (
        <View className="min-w-0 flex-1">
          <Section
            title={t.tendersForBusinessTitle}
            action={{ label: t.homeAllTenders, href: "/opportunities?kind=tender" }}
          >
            {phone || tenders.length > 0 ? (
              <Text className="font-figtree text-[13px] text-ink-2">{t.tendersForBusinessWhy}</Text>
            ) : null}
            {tenders.length ? (
              tenders.map((m) => <MatchRow key={m.id} match={m} />)
            ) : (
              <Text className="font-figtree text-sm text-ink-2">{t.homeMatchesEmpty}</Text>
            )}
          </Section>
        </View>
      ) : null}
    </View>
  );
}

function ActivityRow({
  icon: Icon,
  label,
  count,
  href,
  compact,
}: {
  icon: typeof Lightbulb;
  label: string;
  count: number;
  href: string;
  compact?: boolean;
}) {
  const palette = usePalette();
  return (
    <LinkButton
      href={href}
      label={`${label}: ${count}`}
      className={`min-h-[44px] flex-row items-center ${compact ? "min-w-0 flex-1 gap-2 rounded-lg bg-surface-2 px-2.5 py-2" : "gap-3 border-t border-line"}`}
    >
      <Icon size={17} color={palette.ink2} aria-hidden />
      <Text className="flex-1 font-figtree text-[14px] text-ink">{label}</Text>
      <Text className="font-figtree-extrabold text-[15px] text-ink">{count}</Text>
      <ChevronRight size={16} color={palette.ink} aria-hidden />
    </LinkButton>
  );
}

/**
 * S08 on the combined canvas (U01, rebuilt to the board Member-Dashboard in V04). No platform-wide figure is ever
 * loaded (PRD section 7, criterion 1); the only counts are the member's own activity.
 */
export function DashboardScreen({
  api,
  connections,
  widgets,
  news,
  people,
  profile,
  scan,
  activity,
  poster,
  today = new Date(),
}: {
  api: DashboardApi;
  connections: ConnectionsApi;
  widgets?: DashboardWidgetsApi;
  news?: MemberNewsApi;
  people?: PeopleYouMayKnowApi;
  profile?: Pick<ProfileApi, "load">;
  scan?: ScanApi;
  activity?: () => Promise<MyActivity>;
  poster?: React.ComponentProps<typeof PosterHome>["api"];
  today?: Date;
}) {
  const { t, language } = useLanguage();
  const phone = usePhone();
  const ownProfile = useCachedLoad(
    ["home", "profile", language],
    () => profile?.load(null, language) ?? Promise.resolve(null),
    0,
    { enabled: Boolean(profile) },
  );
  const mine = useCachedLoad(["home", "activity"], () =>
    activity ? activity().catch(() => null) : Promise.resolve(null),
  );

  const [actionFailed, setActionFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const home = useCachedLoad(
    ["home"],
    async (): Promise<DashboardData> => {
      const [welcome, received, sent, registrations] = await Promise.all([
        api.welcome(),
        connections.received(),
        connections.sent(),
        api.registrations(),
      ]);
      if (!welcome) throw new Error("no welcome");
      return { welcome, received, sent, registrations };
    },
    attempt,
  );
  const loaded = home.state === "ready" ? home.value : null;

  const answer = async (requestId: string, accept: boolean) => {
    setActionFailed(false);
    if (await connections.answer(requestId, accept).catch(() => false)) setAttempt((a) => a + 1);
    else setActionFailed(true);
  };

  if (home.state === "failed")
    return <ErrorState message={t.dashboardLoadFailed} onRetry={() => setAttempt((a) => a + 1)} />;
  if (!loaded)
    return (
      <View role="status" aria-label={t.loading} aria-busy className="gap-5">
        <View
          aria-hidden
          className="kc-home-spotlight gap-4 rounded-card border border-line bg-surface p-5 sm:p-10"
        >
          <SkeletonBlock className="h-3 w-1/3 max-w-[12rem]" />
          <SkeletonBlock className="h-9 w-4/5 max-w-[23rem] sm:h-14" />
          <SkeletonBlock className="h-5 w-28" />
          <SkeletonBlock className="h-12 w-44 rounded-xl" />
        </View>
        <View aria-hidden className={phone ? "" : "flex-row items-start gap-5"}>
          <View className="min-w-0 flex-[1.65]">
            <LoadingRows />
          </View>
          {phone ? null : (
            <View className="min-w-0 flex-1">
              <LoadingRows rows={2} />
            </View>
          )}
        </View>
      </View>
    );

  const { welcome } = loaded;
  const requests = (
    <Section
      title={t.dashboardRequests}
      homeEmpty={loaded.received.length === 0}
      action={{ label: t.homeSeeAll, href: "/connections" }}
    >
      <Message text={actionFailed ? t.actionFailed : null} />
      {loaded.received.length > 0 ? (
        <Text className="font-figtree text-[13px] text-ink-2">
          {t.homeWaitingForYou(loaded.received.length)}
        </Text>
      ) : (
        <Text className="font-figtree text-[15px] text-ink-2">{t.noRequestsWaiting}</Text>
      )}
      {loaded.received.slice(0, 5).map((r) => (
        <ReceivedRequestRow
          key={r.requestId}
          request={r}
          onAnswer={(accept) => answer(r.requestId, accept)}
        />
      ))}
    </Section>
  );
  const counts = mine.state === "ready" ? mine.value : null;
  const anything =
    loaded.sent.length > 0 ||
    loaded.registrations.length > 0 ||
    Boolean(counts && (counts.applications || counts.ideaRequests));
  const latestApplication = counts?.latestApplication;
  const registrations = loaded.registrations.slice(0, latestApplication ? 2 : 3);
  const sentRequests = loaded.sent.slice(0, 3 - registrations.length - (latestApplication ? 1 : 0));
  const activityCard = (
    <Section title={t.myActivity} homeEmpty={!anything && mine.state === "ready"}>
      <View className={phone ? "" : "gap-2"}>
        <View className={phone ? "" : "flex-row gap-2"}>
          <ActivityRow
            compact={!phone}
            icon={UserPlus}
            label={t.homeRequestsSent}
            count={loaded.sent.length}
            href="/connections"
          />
          <ActivityRow
            compact={!phone}
            icon={Briefcase}
            label={t.homeApplications}
            count={counts?.applications ?? 0}
            href="/opportunities/responses"
          />
        </View>
        <View className={phone ? "" : "flex-row gap-2"}>
          <ActivityRow
            compact={!phone}
            icon={Lightbulb}
            label={t.homeIdeaRequests}
            count={counts?.ideaRequests ?? 0}
            href="/ideas"
          />
          <ActivityRow
            compact={!phone}
            icon={Calendar}
            label={t.homeTrainingEvents}
            count={loaded.registrations.length}
            href="/training"
          />
        </View>
        {registrations.length ? (
          <View className="border-t border-line pt-1.5">
            {registrations.map((r) => (
              <RegistrationRow key={`${r.kind}-${r.id}`} item={r} />
            ))}
          </View>
        ) : null}
        {sentRequests.map((r) => (
          <PersonRow key={r.requestId} person={r}>
            <Text className="font-figtree text-sm text-ink-2">{t.requestSent}</Text>
          </PersonRow>
        ))}
        {latestApplication ? (
          <View className="flex-row items-center justify-between gap-2 border-t border-line pt-3">
            <Text className="flex-1 font-figtree text-[14px] text-ink">
              {latestApplication.title}
            </Text>
            <Text className="rounded-full bg-good-soft px-2.5 py-1 font-figtree-bold text-[12px] text-good-text">
              {t.homeResponseStatus(latestApplication.status)}
            </Text>
          </View>
        ) : null}
      </View>
      {!anything && phone ? (
        <EmptyState compact title={t.activityEmptyTitle} message={t.activityEmptyMessage} />
      ) : null}
      {!anything && !phone ? (
        <Text className="font-figtree text-sm text-ink-2">{t.activityEmptyTitle}</Text>
      ) : null}
    </Section>
  );
  const business = welcome.categories.includes("businessperson");
  const latest = widgets ? (
    <LatestItems api={widgets} withFeatured={false} previewLimit={phone ? 3 : 6} />
  ) : null;
  const matches = scan ? <HomeMatches scan={scan} business={business} /> : null;
  const suggestions = people ? <PeopleYouMayKnow api={people} /> : null;
  const featured = widgets ? <FeaturedList api={widgets} /> : null;
  const updates = news ? <NewsPreview api={news} /> : null;
  const posterHome = poster && welcome.level >= POSTER_LEVEL ? <PosterHome api={poster} /> : null;
  const profileChecklist =
    ownProfile.state === "ready" && ownProfile.value ? (
      <NextSteps profile={ownProfile.value} home />
    ) : null;
  return (
    <View className="kc-brand-web kc-home gap-5">
      <HomeHeader welcome={welcome} today={today} />
      <HomeActions welcome={welcome} primary={false} />
      {phone ? (
        <>
          {latest}
          {matches}
          {suggestions}
          {requests}
          {posterHome}
          {activityCard}
          {profileChecklist}
          {featured}
          {updates}
        </>
      ) : (
        <View className="flex-row items-start gap-5">
          <View className="min-w-0 flex-[1.65] gap-5">
            {latest}
            {matches}
            {suggestions}
            {posterHome}
          </View>
          <View className="min-w-0 flex-1 gap-5">
            {requests}
            {activityCard}
            {profileChecklist}
            {featured}
            {updates}
          </View>
        </View>
      )}
    </View>
  );
}
