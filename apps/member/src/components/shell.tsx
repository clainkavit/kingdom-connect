import { isCurrent, memberNav, memberPhoneTabs, type NavItem } from "@kingdom-connect/shared";
import logo from "../../assets/brand/logos/kc-mark.png";
import { usePathname, useRouter } from "expo-router";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import Search from "lucide-react-native/icons/search";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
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
import { EnterOnChange } from "./motion";
import { LinkButton } from "./link-button";
import { NotificationBell } from "./notifications";
import { PhoneHeaderProvider, usePhoneHeaderSlot } from "./phone-header";
import { NavIcon } from "./nav-icon";
import { ProfileLink } from "./profile-link";
import { usePalette } from "./palette";

const WIDE = 881;
const INLINE_NAV = 1240;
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
      <Image source={logo} aria-hidden resizeMode="contain" style={{ width: 34, height: 34 }} />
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

function TopSearch({ compact, pathname }: { compact: boolean; pathname: string }) {
  const { t, platformName } = useLanguage();
  const palette = usePalette();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => setOpen(false), [pathname]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const submit = () => {
    if (!q.trim()) return;
    if (compact) close();
    router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  const field = (
    <View
      nativeID="member-header-search-field"
      className="min-h-[48px] w-full max-w-[400px] flex-row items-center gap-2.5 rounded-xl border border-line bg-bg px-3.5"
    >
      <Search size={18} color={palette.ink2} aria-hidden />
      <TextInput
        nativeID="member-header-search"
        aria-label={t.searchEverything(platformName)}
        placeholder={t.searchPlaceholder}
        placeholderTextColor={palette.ink3}
        value={q}
        onChangeText={setQ}
        onSubmitEditing={submit}
        autoFocus={compact}
        onKeyPress={({ nativeEvent }) => {
          if (compact && nativeEvent.key === "Escape") close();
        }}
        returnKeyType="search"
        className="min-w-0 flex-1 font-figtree text-[15px] text-ink"
      />
    </View>
  );
  return compact ? (
    <View className="relative justify-center" style={{ zIndex: 11 }}>
      <Pressable
        ref={trigger}
        role="button"
        aria-label={t.searchEverything(platformName)}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        className="h-12 w-12 items-center justify-center rounded-xl border border-line bg-bg active:opacity-80"
      >
        <Search size={19} color={palette.ink2} aria-hidden />
      </Pressable>
      {open ? (
        <View
          style={{ position: "absolute", top: 60, left: 0, width: 300 }}
          className="rounded-xl border border-line bg-surface p-2 shadow-md"
        >
          {field}
        </View>
      ) : null}
    </View>
  ) : (
    <View className="min-w-[150px] flex-1 basis-0 items-center justify-center py-3">{field}</View>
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

function NavGlyph({
  item,
  color,
  size,
  unreadMessages,
}: {
  item: NavItem;
  color: string;
  size: number;
  unreadMessages: number;
}) {
  return (
    <View>
      <NavIcon name={item.icon} size={size} color={color} />
      {item.href === "/messages" ? <CountBadge count={unreadMessages} /> : null}
    </View>
  );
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
  const compact = width < 1120;
  const inline = width >= INLINE_NAV;
  return (
    <View
      nativeID="member-desktop-bar"
      style={{ zIndex: 10 }}
      className="kc-brand-web kc-member-chrome border-b border-line bg-surface"
    >
      <View className="mx-auto min-h-[72px] w-full max-w-[1600px] flex-row items-stretch gap-3 px-5">
        <MemberBrand showName={width >= 960} />
        <TopSearch compact={compact} pathname={pathname} />
        <View
          role="navigation"
          aria-label={t.memberMenu}
          className={`flex-row items-stretch justify-center gap-1 ${compact ? "flex-1" : ""}`}
        >
          {memberNav.map((item) => {
            const current = isCurrent(pathname, item);
            return (
              <LinkButton
                key={item.href}
                href={item.href}
                current={current}
                label={label(item)}
                className={`kc-member-nav-link min-w-[56px] items-center justify-center border-b-[3px] px-2 ${inline ? "flex-row gap-2" : "gap-1"} ${current ? "border-blue" : "border-transparent"}`}
              >
                <NavGlyph
                  item={item}
                  size={20}
                  color={current ? royal : muted}
                  unreadMessages={unreadMessages}
                />
                <Text
                  className={`text-[13px] ${current ? "font-figtree-bold text-blue" : "font-figtree-semibold text-ink-2"}`}
                >
                  {t[item.key]}
                </Text>
              </LinkButton>
            );
          })}
        </View>
        <View className="flex-row items-center gap-1 border-l border-line pl-2.5">
          <NotificationBell count={unread} color={muted} />
          <LanguageMenu />
          <ProfileLink color={royal} />
        </View>
      </View>
    </View>
  );
}

function TabBar({ pathname, unreadMessages }: { pathname: string; unreadMessages: number }) {
  const { t } = useLanguage();
  const label = useNavLabel(unreadMessages);
  return (
    <View
      role="navigation"
      aria-label={t.memberTabs}
      className="kc-brand-web kc-member-chrome kc-member-tabs flex-row border-t border-line bg-surface px-1 pb-2 pt-1.5"
    >
      {memberPhoneTabs.map((item) => {
        const current = isCurrent(pathname, item);
        return (
          <LinkButton
            key={item.href}
            href={item.href}
            current={current}
            label={label(item)}
            className="kc-member-tab min-h-[56px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl"
          >
            <View
              className={`h-7 w-11 items-center justify-center rounded-full ${current ? "bg-blue-soft" : ""}`}
            >
              <NavGlyph
                item={item}
                size={21}
                color={current ? royal : muted}
                unreadMessages={unreadMessages}
              />
            </View>
            <Text
              className={`kc-member-tab-label max-w-full text-center text-[11px] ${current ? "font-figtree-bold text-blue" : "font-figtree-medium text-ink-2"}`}
            >
              {t[item.key]}
            </Text>
          </LinkButton>
        );
      })}
    </View>
  );
}

/** A phone shows either the main tools or the current detail page's back link and title. */
function PhoneBand({ unread }: { unread: number }) {
  const { t } = useLanguage();
  const header = usePhoneHeaderSlot();
  const { width } = useWindowDimensions();
  const showName = width >= 360;
  if (header?.home)
    return (
      <View
        style={{ zIndex: 10 }}
        className="kc-brand-web kc-member-chrome kc-member-phone-header gap-1.5 border-b border-line bg-bg px-4 pb-4 pt-2"
      >
        <View style={{ zIndex: 20 }} className="flex-row items-center justify-between">
          <MemberBrand showName={showName} />
          <View className="flex-row items-center">
            <NotificationBell count={unread} color={muted} />
            <LanguageMenu />
            <ProfileLink color={royal} />
          </View>
        </View>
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
      className="kc-brand-web kc-member-chrome flex-row items-center justify-between gap-1 border-b border-line bg-surface px-4 py-2"
    >
      <MemberBrand showName={showName} />
      <View className="flex-row items-center">
        <NotificationBell count={unread} color={muted} />
        <LanguageMenu />
        <ProfileLink color={royal} />
      </View>
    </View>
  );
}

export function MemberShell(props: {
  children: React.ReactNode;
  unread?: number;
  unreadMessages?: number;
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
}: {
  children: React.ReactNode;
  unread?: number;
  unreadMessages?: number;
}) {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const wide = width >= WIDE;
  const brandedPage =
    pathname === "/" ||
    pathname === "/people" ||
    pathname === "/growth" ||
    pathname.startsWith("/messages") ||
    pathname.startsWith("/profile") ||
    pathname.startsWith("/opportunities");
  return (
    <View className={`flex-1 bg-bg ${brandedPage ? "kc-brand-web" : ""}`}>
      {wide ? (
        <TopBar pathname={pathname} unread={unread} unreadMessages={unreadMessages} width={width} />
      ) : (
        <PhoneBand unread={unread} />
      )}
      <ScrollView
        className="flex-1"
        contentContainerClassName={wide ? "items-center px-10 py-6" : "px-5 py-4"}
      >
        <View role="main" className={wide ? "w-full max-w-[1360px]" : ""}>
          <EnterOnChange value={pathname}>{children}</EnterOnChange>
        </View>
      </ScrollView>
      {wide ? null : <TabBar pathname={pathname} unreadMessages={unreadMessages} />}
    </View>
  );
}
