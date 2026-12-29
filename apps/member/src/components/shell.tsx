import { isCurrent, memberNav, memberPhoneTabs, type NavItem } from "@kingdom-connect/shared";
import logo from "../../assets/brand/kc-crown-transparent.png";
import { usePathname, useRouter } from "expo-router";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import Search from "lucide-react-native/icons/search";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Animated,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useLanguage } from "../lib/language";
import { LanguageMenu } from "./language-menu";
import { EnterOnChange, usePop, useSlidingThumb } from "./motion";
import { TabIcon } from "./tab-icon";
import { LinkButton } from "./link-button";
import { NotificationBell } from "./notifications";
import { PhoneHeaderProvider, usePhoneHeaderSlot } from "./phone-header";
import { ProfileLink } from "./profile-link";
import { usePalette } from "./palette";

const WIDE = 881;
const royal = Platform.OS === "web" ? "var(--kc-blue)" : "#4a2c82";
const muted = Platform.OS === "web" ? "var(--kc-ink-2)" : "#5d5770";

function MemberBrand({ showName = true }: { showName?: boolean }) {
  const { platformName } = useLanguage();
  const name = platformName || "Kingdom Connect";
  return (
    <LinkButton
      href="/"
      label={name}
      className="min-h-[48px] flex-row items-center gap-2 rounded-xl"
    >
      <Image source={logo} aria-hidden resizeMode="contain" style={{ width: 32, height: 32 }} />
      {showName ? (
        <Text
          numberOfLines={1}
          className="kc-member-wordmark max-w-[185px] font-figtree-extrabold text-base text-blue"
        >
          {name}
        </Text>
      ) : null}
    </LinkButton>
  );
}

function TopSearch({ pathname }: { pathname: string }) {
  const { t, platformName } = useLanguage();
  const palette = usePalette();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [animateSearch, setAnimateSearch] = useState(false);
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (Platform.OS !== "web" || !open) return;
    input.current?.focus();

    const dismissOutside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (document.getElementById("member-header-search-trigger")?.contains(target)) return;
      if (document.getElementById("member-header-search-panel")?.contains(target)) return;
      setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setAnimateSearch(false);
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("keydown", dismissOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("keydown", dismissOnEscape, true);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const submit = () => {
    if (!q.trim()) return;
    close();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  const web = Platform.OS === "web";
  const field = (
    <View
      nativeID={web ? undefined : "member-header-search-panel"}
      style={
        web
          ? undefined
          : {
              position: "absolute",
              right: 0,
              top: "100%",
              width: Math.min(420, width - 32),
              marginTop: 10,
              zIndex: 11,
            }
      }
      className="kc-header-search-field flex-row items-center gap-3 rounded-2xl border border-line bg-surface py-1 pl-4 pr-1"
    >
      <Search size={19} color={palette.ink2} aria-hidden />
      <TextInput
        ref={input}
        nativeID="member-header-search"
        aria-label={t.searchEverything(platformName)}
        placeholder={t.searchPlaceholder}
        placeholderTextColor={palette.ink3}
        value={q}
        onChangeText={setQ}
        onSubmitEditing={submit}
        autoFocus={!web}
        onKeyPress={({ nativeEvent }) => {
          if (!web && nativeEvent.key === "Escape") close();
        }}
        returnKeyType="search"
        className="min-w-0 flex-1 self-stretch font-figtree text-[15px] text-ink"
      />
      <Pressable
        role="button"
        aria-label={t.searchButton}
        disabled={!q.trim()}
        onPress={submit}
        className="w-12 items-center justify-center rounded-xl bg-blue-soft disabled:opacity-40"
      >
        <ArrowRight size={19} color={palette.ink2} aria-hidden />
      </Pressable>
    </View>
  );
  return (
    <>
      <Pressable
        ref={trigger}
        nativeID="member-header-search-trigger"
        role="button"
        aria-label={t.searchEverything(platformName)}
        aria-expanded={open}
        aria-controls={open ? "member-header-search-panel" : undefined}
        onPress={({ nativeEvent }) => {
          if (open) {
            close();
          } else {
            setAnimateSearch("detail" in nativeEvent && Number(nativeEvent.detail) > 0);
            setOpen(true);
          }
        }}
        className={`kc-header-search-trigger h-12 flex-row items-center justify-center gap-2 rounded-full px-3 active:opacity-80 ${open ? "bg-blue-soft" : ""}`}
      >
        <Search size={19} color={palette.ink2} aria-hidden />
        <Text
          aria-hidden
          className="kc-header-search-caption font-figtree-semibold text-sm text-ink-2"
        >
          {t.searchButton}
        </Text>
      </Pressable>
      {web ? (
        <div
          id="member-header-search-panel"
          inert={!open}
          aria-hidden={!open || undefined}
          data-open={open}
          data-animate={animateSearch}
        >
          {field}
        </div>
      ) : open ? (
        field
      ) : null}
    </>
  );
}

/** A small count on an icon; the screen reader hears it through the link's label instead. */
function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View
      aria-hidden
      style={{ position: "absolute", top: -7, right: -6 }}
      className="min-w-[18px] items-center rounded-full bg-bad px-1"
    >
      <Text className="font-figtree-bold text-[11px] text-white">{count > 9 ? "9+" : count}</Text>
    </View>
  );
}

function useNavLabel(unreadMessages: number) {
  const { t } = useLanguage();
  return (item: NavItem) =>
    item.href === "/messages" && unreadMessages > 0
      ? t.messagesUnread(unreadMessages)
      : t[item.key];
}

function TopBar({
  pathname,
  unread,
  unreadMessages,
  width,
}: {
  pathname: string;
  unread: number;
  unreadMessages: number;
  width: number;
}) {
  const { t } = useLanguage();
  const label = useNavLabel(unreadMessages);
  return (
    <View
      nativeID="member-desktop-bar"
      style={{ zIndex: 10 }}
      className="kc-brand-web kc-member-chrome border-b border-line bg-surface"
    >
      <View className="kc-desktop-header-inner mx-auto w-full max-w-[1520px] flex-row items-center justify-between gap-3 px-5 py-2.5">
        <View className="items-start">
          <MemberBrand showName={width >= 1040} />
        </View>
        <View
          role="navigation"
          aria-label={t.memberMenu}
          className="kc-desktop-destinations flex-row items-center gap-1 rounded-full border border-line bg-bg p-1"
        >
          {memberNav.map((item) => {
            const current = isCurrent(pathname, item);
            return (
              <LinkButton
                key={item.href}
                href={item.href}
                current={current}
                label={label(item)}
                className={`kc-member-nav-link flex-row items-center justify-center gap-1.5 rounded-full px-3 ${current ? "bg-surface" : ""}`}
              >
                <Text
                  className={`text-[13px] ${current ? "font-figtree-bold text-blue" : "font-figtree-semibold text-ink-2"}`}
                >
                  {t[item.key]}
                </Text>
                {item.href === "/messages" && unreadMessages > 0 ? (
                  <Text
                    aria-hidden
                    className="rounded-full bg-blue-soft px-1.5 font-figtree-bold text-[11px] text-blue"
                  >
                    {unreadMessages > 9 ? "9+" : unreadMessages}
                  </Text>
                ) : null}
              </LinkButton>
            );
          })}
        </View>
        <View className="kc-desktop-utilities relative flex-row items-center justify-end gap-2">
          <TopSearch pathname={pathname} />
          <View className="kc-header-account-tools flex-row items-center gap-1 pl-2">
            <NotificationBell count={unread} color={muted} />
            <LanguageMenu />
            <ProfileLink color={royal} />
          </View>
        </View>
      </View>
    </View>
  );
}

function TabBar({ pathname, unreadMessages }: { pathname: string; unreadMessages: number }) {
  const { t } = useLanguage();
  const label = useNavLabel(unreadMessages);
  const index = memberPhoneTabs.findIndex((item) => isCurrent(pathname, item));
  const { onSlotLayout, thumbStyle, ready } = useSlidingThumb(index, memberPhoneTabs.length);
  return (
    <View className="kc-member-dock bg-bg px-2 pb-2 pt-1.5">
      <View
        role="navigation"
        aria-label={t.memberTabs}
        className="kc-brand-web kc-member-chrome kc-member-tabs relative flex-row gap-0.5 rounded-[22px] border border-line bg-surface p-1"
      >
        <Animated.View aria-hidden pointerEvents="none" style={thumbStyle}>
          <View className="h-full w-full rounded-[18px] bg-blue-soft" />
        </Animated.View>
        {memberPhoneTabs.map((item, i) => (
          <PhoneTab
            key={item.href}
            item={item}
            current={i === index}
            ownBackground={!ready}
            label={label(item)}
            unreadMessages={unreadMessages}
            onLayout={onSlotLayout(i)}
          />
        ))}
      </View>
    </View>
  );
}

function PhoneTab({
  item,
  current,
  ownBackground,
  label,
  unreadMessages,
  onLayout,
}: {
  item: NavItem;
  current: boolean;
  ownBackground: boolean;
  label: string;
  unreadMessages: number;
  onLayout: ReturnType<ReturnType<typeof useSlidingThumb>["onSlotLayout"]>;
}) {
  const pop = usePop(current);
  return (
    <LinkButton
      href={item.href}
      current={current}
      label={label}
      onLayout={onLayout}
      className={`kc-member-tab min-h-[52px] min-w-0 flex-1 items-center justify-center rounded-[18px] ${current && ownBackground ? "bg-blue-soft" : ""}`}
    >
      <Animated.View style={pop}>
        <TabIcon name={item.icon} size={26} color={current ? royal : muted} filled={current} />
        {item.href === "/messages" ? <CountBadge count={unreadMessages} /> : null}
      </Animated.View>
    </LinkButton>
  );
}

/** A phone shows either the main tools or the current detail page's back link and title. */
function PhoneBand({ unread }: { unread: number }) {
  const { t } = useLanguage();
  const header = usePhoneHeaderSlot();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const tools = (
    <View
      className="kc-member-phone-tools flex-row items-center justify-between gap-1 bg-surface px-4 py-2"
      style={{ zIndex: 20 }}
    >
      <MemberBrand showName={width >= 480} />
      <View className="relative flex-row items-center">
        <TopSearch pathname={pathname} />
        <NotificationBell count={unread} color={muted} />
        <LanguageMenu />
        <ProfileLink color={royal} />
      </View>
    </View>
  );
  if (header?.home)
    return (
      <View
        style={{ zIndex: 10 }}
        className="kc-brand-web kc-member-chrome kc-member-phone-header border-b border-line bg-bg"
      >
        {tools}
        <View className="gap-1.5 border-t border-line px-4 pb-4 pt-3">
          {header.detail ? (
            <Text className="pt-1 font-figtree text-[13px] text-ink-2">{header.detail}</Text>
          ) : null}
          <Text
            role="heading"
            aria-level={1}
            className="font-figtree-extrabold text-[24px] leading-[30px] text-blue"
          >
            {header.title}
          </Text>
          {header.subtitle ? (
            <Text className="font-figtree text-[14px] leading-5 text-ink-2">{header.subtitle}</Text>
          ) : null}
          {header.below ?? null}
        </View>
      </View>
    );
  if (header)
    return (
      <View className="kc-brand-web kc-member-chrome kc-member-phone-header gap-1 border-b border-line bg-surface px-4 pb-4 pt-1">
        {header.back?.onPress ? (
          <Pressable
            role="button"
            aria-label={header.back.label}
            onPress={header.back.onPress}
            className="min-h-[48px] flex-row items-center gap-1 self-start"
          >
            <ChevronLeft size={16} color={royal} aria-hidden />
            <Text className="font-figtree-semibold text-[15px] text-blue">
              {header.back.short ?? t.back}
            </Text>
          </Pressable>
        ) : header.back ? (
          <LinkButton
            href={header.back.href}
            label={header.back.label}
            className="min-h-[48px] flex-row items-center gap-1 self-start"
          >
            <ChevronLeft size={16} color={royal} aria-hidden />
            <Text className="font-figtree-semibold text-[15px] text-blue">
              {header.back.short ?? t.back}
            </Text>
          </LinkButton>
        ) : null}
        <View className="flex-row items-center gap-3.5">
          {header.leading ?? null}
          <View className="min-w-0 flex-1 gap-0.5">
            <Text
              role="heading"
              aria-level={1}
              className="font-figtree-extrabold text-[22px] leading-[28px] text-blue"
            >
              {header.title}
            </Text>
            {header.subtitle ? (
              <Text className="font-figtree text-[14px] leading-5 text-ink-2">
                {header.subtitle}
              </Text>
            ) : null}
            {header.detail ? (
              <Text className="font-figtree text-[13px] leading-5 text-ink-2">{header.detail}</Text>
            ) : null}
          </View>
        </View>
      </View>
    );
  return (
    <View
      style={{ zIndex: 10 }}
      className="kc-brand-web kc-member-chrome border-b border-line bg-surface"
    >
      {tools}
    </View>
  );
}

export function MemberShell(props: {
  children: React.ReactNode;
  unread?: number;
  unreadMessages?: number;
  workspace?: "messages" | "thread";
}) {
  return (
    <PhoneHeaderProvider>
      <ShellFrame {...props} />
    </PhoneHeaderProvider>
  );
}

function ShellFrame({
  children,
  unread = 0,
  unreadMessages = 0,
  workspace,
}: {
  children: React.ReactNode;
  unread?: number;
  unreadMessages?: number;
  workspace?: "messages" | "thread";
}) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const wide = width >= WIDE;
  const messaging =
    workspace ??
    (pathname === "/messages" ? "messages" : pathname.startsWith("/messages/") ? "thread" : null);
  const immersive = !wide && messaging === "thread";
  const documentScroll = Platform.OS === "web" && !wide && !messaging;
  useEffect(() => {
    if (!documentScroll) return;
    document.body.classList.add("kc-member-document-mode");
    return () => document.body.classList.remove("kc-member-document-mode");
  }, [documentScroll]);
  useEffect(() => {
    if (documentScroll && window.scrollY !== 0) window.scrollTo(0, 0);
  }, [documentScroll, pathname]);

  if (documentScroll) {
    return (
      <View className="kc-member-document flex-1 bg-bg">
        <View className="kc-member-document-header bg-surface">
          <PhoneBand unread={unread} />
        </View>
        <View role="main" className="kc-member-document-content px-5 pt-4">
          <EnterOnChange value={pathname}>{children}</EnterOnChange>
        </View>
        <TabBar pathname={pathname} unreadMessages={unreadMessages} />
      </View>
    );
  }

  return (
    <View className="min-h-0 flex-1 bg-bg">
      {wide ? (
        <TopBar pathname={pathname} unread={unread} unreadMessages={unreadMessages} width={width} />
      ) : immersive ? null : (
        <PhoneBand unread={unread} />
      )}
      {messaging ? (
        <View role="main" className={`min-h-0 flex-1 ${wide ? "items-center px-6 py-4" : ""}`}>
          {children}
        </View>
      ) : (
        <ScrollView
          className="kc-member-scroll min-h-0 flex-1"
          contentContainerClassName={wide ? "items-center px-10 py-6" : "px-5 py-4"}
        >
          <View role="main" className={wide ? "w-full max-w-[1360px]" : ""}>
            <EnterOnChange value={pathname}>{children}</EnterOnChange>
          </View>
        </ScrollView>
      )}
      {wide || immersive ? null : <TabBar pathname={pathname} unreadMessages={unreadMessages} />}
    </View>
  );
}
