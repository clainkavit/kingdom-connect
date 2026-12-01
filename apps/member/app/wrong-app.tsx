import { Text } from "react-native";
import { TextButton } from "../src/components/auth-card";
import { EntryCard } from "../src/components/entry-card";
import { Guard, useAuth } from "../src/lib/auth";
import { useLanguage } from "../src/lib/language";

export default function WrongAppScreen() {
  const { signOut } = useAuth();
  const { t, platformName } = useLanguage();
  return (
    <Guard route="wrong_app">
      <EntryCard title={platformName}>
        <Text className="font-figtree text-sm text-ink-2">{t.wrongAppMember}</Text>
        <TextButton label={t.logOut} onPress={signOut} />
      </EntryCard>
    </Guard>
  );
}
