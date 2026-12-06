"use client";

import { AuthCard } from "@/components/auth-card";
import { LoginForm } from "@/components/login-forms";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { forgetIdleSignOut, signedOutForInactivity } from "@/lib/idle";
import { loginClient } from "@/lib/supabase";
import { useLanguage } from "@/lib/language";

export default function LoginPage() {
  const { startSession } = useAuth();
  const { t } = useLanguage();
  const [idle] = useState(signedOutForInactivity);
  useEffect(forgetIdleSignOut, []);
  return (
    <AuthCard title={t.staffLoginTitle} subtitle={t.staffLoginSubtitle}>
      {idle ? (
        <p role="status" className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">
          {t.idleSignedOutStaff}
        </p>
      ) : null}
      <LoginForm client={loginClient} onCodeSent={startSession} />
    </AuthCard>
  );
}
