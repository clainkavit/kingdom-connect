import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { TextButton } from "../src/components/auth-card";
import { EntryCard } from "../src/components/entry-card";
import { GoogleButton } from "../src/components/first-sign-in";
import { returnedFromGoogleWithError, startGoogleSignIn } from "../src/lib/first-sign-in";
import { Message } from "../src/components/form";
import { LoginForm } from "../src/components/login-forms";
import { takeIdleSignOut } from "../src/lib/idle";
import { Guard, useAuth } from "../src/lib/auth";
import { googleSignIn, loginClient } from "../src/lib/supabase";
import { useLanguage } from "../src/lib/language";

export default function LoginScreen() {
  const { startSession } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    void takeIdleSignOut().then(setIdle);
  }, []);
  return (
    <Guard route="login">
      <EntryCard appearance="login" title={t.logIn} subtitle={t.loginSubtitle}>
        <Message tone="info" text={idle ? t.idleSignedOutMember : null} />
        <LoginForm client={loginClient} onCodeSent={startSession} />
        <View className="flex-row flex-wrap items-center gap-x-3">
          <View className="min-w-0 flex-row flex-wrap items-center gap-x-2">
            <Text className="font-figtree text-sm text-ink-2">{t.newHere}</Text>
            <TextButton label={t.createAccount} onPress={() => router.push("/sign-up")} />
          </View>
          <View className="ml-auto">
            <TextButton label={t.forgotPassword} onPress={() => router.push("/forgot-password")} />
          </View>
        </View>
        {googleSignIn ? (
          <View className="gap-3">
            <View className="flex-row items-center gap-3">
              <View className="h-px flex-1 bg-line" />
              <Text className="font-figtree text-sm text-ink-2">{t.orDivider}</Text>
              <View className="h-px flex-1 bg-line" />
            </View>
            <GoogleButton
              enabled
              onPress={startGoogleSignIn}
              returnedWithError={returnedFromGoogleWithError()}
            />
          </View>
        ) : null}
      </EntryCard>
    </Guard>
  );
}
