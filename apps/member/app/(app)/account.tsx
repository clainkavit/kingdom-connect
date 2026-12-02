import { isLooking } from "@kingdom-connect/shared";
import { Text, View } from "react-native";
import { TextButton } from "../../src/components/auth-card";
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
    <>
      <ScreenTitle>{t.myAccount}</ScreenTitle>
      {isLooking(accessToken) ? (
        <LinkButton
          href="/profile/verify"
          label={t.verifyTitle}
          className="mb-4 min-h-[48px] justify-center rounded-card border border-line bg-surface px-4"
        >
          <Text className="font-figtree-semibold text-[15px] text-blue">{t.verifyTitle}</Text>
        </LinkButton>
      ) : null}
      <AccountList profileNote={phone ? <AccountCertificateTip /> : null} />
      <View className="mt-4 flex-row items-center justify-between rounded-card border border-line bg-surface px-4">
        <Text className="font-figtree text-[15px] text-ink">{t.language}</Text>
        <LanguageSwitch />
      </View>
      <View className="mt-4">
        <TextButton label={t.logOut} onPress={signOut} />
      </View>
    </>
  );
}
