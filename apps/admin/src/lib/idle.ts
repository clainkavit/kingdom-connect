import { LAST_ACTIVITY_KEY, SIGNED_OUT_IDLE_KEY } from "@kingdom-connect/shared";
import { supabase } from "./supabase";

/** R35: signs staff out on this device after 30 minutes with nothing happening. */
export async function signOutForInactivity(): Promise<void> {
  sessionStorage.setItem(SIGNED_OUT_IDLE_KEY, "1");
  await supabase.auth.signOut({ scope: "local" });
}

/** True on the sign-in page shown after an idle sign-out, until `forgetIdleSignOut`. */
export function signedOutForInactivity(): boolean {
  return sessionStorage.getItem(SIGNED_OUT_IDLE_KEY) === "1";
}

export function forgetIdleSignOut(): void {
  sessionStorage.removeItem(SIGNED_OUT_IDLE_KEY);
}

export const idleDeps = {
  read: async () => localStorage.getItem(LAST_ACTIVITY_KEY),
  write: async (stored: string) => localStorage.setItem(LAST_ACTIVITY_KEY, stored),
  touch: async () => {
    await supabase.rpc("touch_session");
  },
  signOut: signOutForInactivity,
};
