import { useRouter } from "expo-router";
import { EntryCard } from "../src/components/entry-card";
import { ForgotPasswordForm } from "../src/components/login-forms";
import { useLanguage } from "../src/lib/language";
import { loginClient } from "../src/lib/supabase";

export default function ForgotPasswordScreen() {
  const { t } = useLanguage();
  const router = useRouter();
  const logIn = () => router.replace("/login");
  return (
    <EntryCard
      appearance="reset"
      title={t.forgotTitle}
      back={{ label: t.backToLogIn, onPress: logIn }}
    >
      <ForgotPasswordForm client={loginClient} onLogIn={logIn} />
    </EntryCard>
  );
}
