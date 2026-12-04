import type { ComponentProps } from "react";
import { AuthCard } from "./auth-card";

export type EntryAppearance = "signup" | "login" | "code" | "phone" | "reset" | "recovery";

export function EntryCard({
  appearance: _appearance,
  scrollForm: _scrollForm,
  ...props
}: ComponentProps<typeof AuthCard> & { appearance?: EntryAppearance; scrollForm?: boolean }) {
  return <AuthCard {...props} />;
}
