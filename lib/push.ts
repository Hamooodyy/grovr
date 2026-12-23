/**
 * Sends push notifications through Expo's push service (free; it relays to Apple).
 * Tokens Expo reports as gone (app deleted, notifications revoked) are removed.
 * Set EXPO_ACCESS_TOKEN in Vercel to require it on every send ("enhanced security" in the Expo dashboard).
 */

import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { pushTokens } from "@/lib/db/schema";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const MAX_PER_REQUEST = 100; // Expo's limit

export interface PushMessage {
  to: string;
  title?: string;
  body: string;
  /** Read by the app when the notification is tapped */
  data?: Record<string, string>;
}

interface Ticket {
  status: "ok" | "error";
  message?: string;
  details?: { error?: string };
}

/** Sends the messages; returns how many Expo accepted. Never throws. */
export async function sendPush(messages: PushMessage[]): Promise<number> {
  let accepted = 0;
  const gone: string[] = [];

  for (let i = 0; i < messages.length; i += MAX_PER_REQUEST) {
    const batch = messages.slice(i, i + MAX_PER_REQUEST);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...(process.env.EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch.map((m) => ({ ...m, sound: "default" }))),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        console.error(`[push] Expo returned ${res.status}`);
        continue;
      }
      const tickets = ((await res.json()) as { data?: Ticket[] }).data ?? [];
      tickets.forEach((t, j) => {
        if (t.status === "ok") accepted++;
        else if (t.details?.error === "DeviceNotRegistered") gone.push(batch[j].to);
        else console.warn(`[push] not sent: ${t.details?.error ?? t.message ?? "unknown"}`);
      });
    } catch (err) {
      console.error("[push] send failed:", err);
    }
  }

  if (gone.length > 0) {
    await db.delete(pushTokens).where(inArray(pushTokens.token, gone));
    console.log(`[push] removed ${gone.length} token(s) for phones that are gone`);
  }
  return accepted;
}

/** An Expo push token, e.g. "ExponentPushToken[xxxxxxxx]" */
export function isExpoPushToken(token: string): boolean {
  return /^Expo(nent)?PushToken\[[^\]]{10,200}\]$/.test(token);
}
