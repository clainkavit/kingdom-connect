import { isLooking } from "@kingdom-connect/shared";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import LogOut from "lucide-react-native/icons/log-out";
import ShieldCheck from "lucide-react-native/icons/shield-check";
import { Pressable, Text, View } from "react-native";
import { LinkButton } from "../../src/components/link-button";
import { LanguageSwitch } from "../../src/components/language-switch";
import { AccountList, ScreenTitle } from "../../src/components/screens";
import { AccountCertificateTip } from "../../src/components/profile-link";
import { usePhone } from "../../src/components/sheet";
import { useAuth } from "../../src/lib/auth";
import { useLanguage } from "../../src/lib/language";

export default function AccountScreen() {
  const { signOut, accessToken } = useAuth();
  const { t } = useLanguage();
  const phone = usePhone();
  return (
    <View className="kc-brand-web kc-account w-full max-w-[800px] gap-4 self-center">
      <View className="kc-account-intro rounded-card border border-line bg-surface p-5">
        <ScreenTitle>{t.myAccount}</ScreenTitle>
      </View>
      {isLooking(accessToken) ? (
        <LinkButton
          href="/profile/verify"
          label={t.verifyTitle}
          className="kc-account-row min-h-[64px] flex-row items-center gap-3 rounded-xl border border-line bg-blue-soft px-4"
        >
          <View className="kc-account-icon h-10 w-10 items-center justify-center rounded-xl bg-surface">
            <ShieldCheck size={19} aria-hidden />
          </View>
          <Text className="min-w-0 flex-1 font-figtree-bold text-[15px] text-blue">
            {t.verifyTitle}
          </Text>
          <ChevronRight size={17} aria-hidden />
        </LinkButton>
      ) : null}
      <AccountList profileNote={phone ? <AccountCertificateTip /> : null} />
      <View className="min-h-[64px] flex-row flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2">
        <Text className="font-figtree-semibold text-[15px] text-ink">{t.language}</Text>
        <LanguageSwitch pill />
      </View>
      <Pressable
        role="button"
        aria-label={t.logOut}
        onPress={signOut}
        className="kc-account-logout min-h-[48px] flex-row items-center gap-2 self-start rounded-xl border border-line bg-surface px-4"
      >
        <LogOut size={17} aria-hidden />
        <Text className="font-figtree-semibold text-sm text-bad-text">{t.logOut}</Text>
      </Pressable>
    </View>
  );
}
