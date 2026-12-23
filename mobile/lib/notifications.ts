/**
 * The daily notification on the phone: asking permission, registering this phone with the server,
 * and unregistering it on sign-out. The server decides what to send and when (once a day).
 * A simulator can't get a push token, so everything here fails quietly there.
 */

import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { registerPushToken, removePushToken } from "./api";

type GetToken = () => Promise<string | null>;
export type PushPermission = "granted" | "denied" | "undetermined";

// Shown as a banner even while the app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function pushPermission(): Promise<PushPermission> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    return status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";
  } catch {
    return "undetermined";
  }
}

/** This phone's Expo push token, or null (simulator, no permission, no network) */
async function devicePushToken(): Promise<string | null> {
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return data || null;
  } catch {
    return null;
  }
}

/** Registers this phone if notifications are already allowed (keeps the server's token fresh). */
export async function registerIfAllowed(getToken: GetToken): Promise<void> {
  if ((await pushPermission()) !== "granted") return;
  const [pushToken, token] = await Promise.all([devicePushToken(), getToken()]);
  if (!pushToken || !token) return;
  await registerPushToken(token, pushToken, Platform.OS === "android" ? "android" : "ios").catch(() => {});
}

/**
 * Asks iOS for permission (only possible once; after a "Don't allow", only Settings can change it)
 * and registers the phone. Returns the resulting permission.
 */
export async function askAndRegister(getToken: GetToken): Promise<PushPermission> {
  let status = await pushPermission();
  if (status === "undetermined") {
    try {
      const res = await Notifications.requestPermissionsAsync();
      status = res.status === "granted" ? "granted" : res.status === "denied" ? "denied" : "undetermined";
    } catch {
      return "undetermined";
    }
  }
  if (status === "granted") await registerIfAllowed(getToken);
  return status;
}

/** Before signing out: this phone stops getting the account's notifications. Never throws. */
export async function unregisterPush(getToken: GetToken): Promise<void> {
  try {
    const [pushToken, token] = await Promise.all([devicePushToken(), getToken()]);
    if (pushToken && token) await removePushToken(token, pushToken);
  } catch {
    /* signing out must not fail because of this */
  }
}
