import AsyncStorage from "@react-native-async-storage/async-storage";
import { LAST_ACTIVITY_KEY, SIGNED_OUT_IDLE_KEY } from "@kingdom-connect/shared";
import { supabase } from "./supabase";

let idleSignOut = false;

/** R35: remembered until the log-in page has said why the member was signed out. */
export async function signOutForInactivity(): Promise<void> {
  idleSignOut = true;
  await AsyncStorage.setItem(SIGNED_OUT_IDLE_KEY, "1").catch(() => undefined);
  await supabase.auth.signOut({ scope: "local" });
}

export const signedOutForInactivity = () => idleSignOut;

export async function takeIdleSignOut(): Promise<boolean> {
  const stored = await AsyncStorage.getItem(SIGNED_OUT_IDLE_KEY).catch(() => null);
  const was = idleSignOut || stored === "1";
  idleSignOut = false;
  await AsyncStorage.removeItem(SIGNED_OUT_IDLE_KEY).catch(() => undefined);
  return was;
}

export const idleStorage = {
  read: () => AsyncStorage.getItem(LAST_ACTIVITY_KEY),
  write: (stored: string) => AsyncStorage.setItem(LAST_ACTIVITY_KEY, stored),
  touch: async () => {
    await supabase.rpc("touch_session");
  },
};
