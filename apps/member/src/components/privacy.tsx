import type { NavItem } from "@kingdom-connect/shared";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useEffect, useState } from "react";
import type { ContactApi } from "../lib/contact";
import { ContactDetails } from "./contact-details";
import { Text, View } from "react-native";
import { useLanguage } from "../lib/language";
import type { ConnectionsApi } from "../lib/connections";
import type { PrivacyApi, PrivacySettings, PrivacySwitch } from "../lib/privacy";
import { BlockedList } from "./connections";
import { Message, Switch } from "./form";
import { LinkButton } from "./link-button";
import { PageHeader } from "./screens";
import { NavIcon } from "./nav-icon";
import { ErrorState, LoadingRows } from "./states";

function Card({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <View className="gap-1 rounded-card border border-line bg-surface px-4 py-2">
      {title ? (
        <Text role="heading" aria-level={2} className="pt-2 font-figtree-bold text-base text-ink">
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const settingsItems: readonly NavItem[] = [
  { key: "privacyTitle", href: "/settings/privacy", icon: "shield" },
  { key: "businessTitle", href: "/business", icon: "briefcase" },
  { key: "alertsTitle", href: "/settings/alerts", icon: "megaphone" },
  { key: "dataTitle", href: "/settings/data", icon: "file-text" },
];

/** S44: settings destinations, grouped by what the member wants to manage. */
export function SettingsMenu() {
  const { t } = useLanguage();
  return (
    <View className="kc-brand-web kc-account w-full max-w-[800px] gap-4 self-center">
      <PageHeader back={{ label: t.myAccount, href: "/account" }} title={t.navSettings} />
      <View className="rounded-card border border-line bg-surface">
        {settingsItems.map((item, i) => (
          <LinkButton
            key={item.href}
            href={item.href}
            label={t[item.key] as string}
            className={`kc-account-row min-h-[64px] flex-row items-center gap-3 px-4 ${i > 0 ? "border-t border-line" : ""}`}
          >
            <View className="kc-account-icon h-10 w-10 items-center justify-center rounded-xl bg-blue-soft">
              <NavIcon name={item.icon} size={19} color="#4a2c82" />
            </View>
            <Text className="min-w-0 flex-1 font-figtree-semibold text-[15px] text-ink">
              {t[item.key] as string}
            </Text>
            <ChevronRight size={17} aria-hidden />
          </LinkButton>
        ))}
      </View>
    </View>
  );
}

/** S45: hide from the directory, and choose what connections may see. Each switch saves at once. */
export function PrivacyScreen({
  api,
  connections,
  contact,
}: {
  api: PrivacyApi;
  connections: ConnectionsApi;
  contact: ContactApi;
}) {
  const { t } = useLanguage();
  const [settings, setSettings] = useState<PrivacySettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [saving, setSaving] = useState<PrivacySwitch | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api.load().then(
      (loaded) => live && setSettings(loaded),
      () => live && setLoadFailed(true),
    );
    return () => {
      live = false;
    };
  }, [api, attempt]);

  if (loadFailed)
    return (
      <ErrorState
        message={t.privacyLoadFailed}
        onRetry={() => {
          setLoadFailed(false);
          setAttempt((a) => a + 1);
        }}
      />
    );
  if (!settings) return <LoadingRows />;

  const saveSwitch = async (key: PrivacySwitch, on: boolean) => {
    setSaveFailed(false);
    setSaving(key);
    setSettings((s) => s && { ...s, [key]: on });
    const saved = await api.set(key, on).catch(() => false);
    setSaving(null);
    if (!saved) {
      setSettings((s) => s && { ...s, [key]: !on });
      setSaveFailed(true);
    }
  };

  const switchFor = (key: PrivacySwitch, label: string, hint: string) => (
    <Switch
      label={label}
      hint={hint}
      checked={settings[key]}
      onChange={(on) => saveSwitch(key, on)}
      disabled={saving === key}
    />
  );

  return (
    <View className="kc-brand-web kc-account w-full max-w-[800px] gap-4 self-center">
      <PageHeader
        back={{ label: t.navSettings, href: "/settings" }}
        title={t.privacyTitle}
        subtitle={t.privacyIntro}
      />
      <Message text={saveFailed ? t.privacySaveFailed : null} />
      <Card>{switchFor("hidden", t.hideFromDirectory, t.hideFromDirectoryHint)}</Card>
      <Card title={t.sharingTitle}>
        {switchFor("sharePhone", t.sharePhone, settings.phone || t.notGiven)}
        {switchFor("shareEmail", t.shareEmail, settings.email || t.notGiven)}
        {switchFor("shareAddress", t.shareAddress, settings.address || t.notGiven)}
      </Card>
      <Card>
        <ContactDetails
          api={contact}
          phone={settings.phone}
          email={settings.email}
          address={settings.address}
          onChanged={() => setAttempt((a) => a + 1)}
        />
      </Card>
      <BlockedList api={connections} />
    </View>
  );
}
