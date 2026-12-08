/**
 * Daily usage limits for AI features, counted per user per local calendar day.
 *
 * - scan: kitchen photo scans, 3/day (roughly one each for fridge, pantry, spices)
 * - chat: recipe chat messages, 30/day
 * - cook: questions asked during Cook mode, 50/day (more generous so nobody runs out mid-recipe)
 *
 * Only successful uses count: routes reserve a slot up front and give it back
 * if the AI call fails. If KV is unavailable we let the request through rather
 * than block the user.
 */

import { CHAT_PREFIX, COOK_PREFIX, kvDecr, kvGet, kvIncr, SCAN_PREFIX } from "@/lib/kv";

export type LimitedFeature = "scan" | "chat" | "cook";

const FREE_DAILY_LIMITS: Record<LimitedFeature, number> = {
  scan: 3,
  chat: 30,
  cook: 50,
};

const KEY_PREFIX: Record<LimitedFeature, string> = {
  scan: SCAN_PREFIX,
  chat: CHAT_PREFIX,
  cook: COOK_PREFIX,
};

// Counters outlive the day they track by a margin, then expire on their own
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

/**
 * How many uses of a feature this user gets per day; null means unlimited.
 * This is the one place to change when a subscription unlocks unlimited use.
 */
export function getDailyLimit(feature: LimitedFeature): number | null {
  return FREE_DAILY_LIMITS[feature];
}

/**
 * The user's local date (YYYY-MM-DD), as sent by the app.
 * Only accepted within a day of the server's UTC date, so changing the
 * date sent can't be used to get extra uses; otherwise the UTC date is used.
 */
export function resolveLocalDate(localDate: unknown): string {
  const utc = new Date().toISOString().slice(0, 10);
  if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return utc;
  const diffDays = Math.abs(Date.parse(localDate) - Date.parse(utc)) / 86_400_000;
  return diffDays <= 1 ? localDate : utc;
}

function counterKey(feature: LimitedFeature, clerkUserId: string, date: string): string {
  return `${KEY_PREFIX[feature]}${clerkUserId}:${date}`;
}

export interface Quota {
  limit: number | null; // null = unlimited
  used: number;
  remaining: number | null; // null = unlimited
}

export async function getQuota(
  feature: LimitedFeature,
  clerkUserId: string,
  date: string
): Promise<Quota> {
  const limit = getDailyLimit(feature);
  if (limit === null) return { limit: null, used: 0, remaining: null };
  const used = Number((await kvGet<number>(counterKey(feature, clerkUserId, date))) ?? 0);
  return { limit, used, remaining: Math.max(0, limit - used) };
}

/**
 * - reserved: one of today's uses was claimed (give it back with release if the request fails)
 * - untracked: unlimited user, or KV is down, so nothing was counted
 * - limit_reached: none left today
 */
export type Reservation = "reserved" | "untracked" | "limit_reached";

/**
 * Claims one use for today.
 * Claiming before the work (rather than checking, then counting) stops
 * two requests sent at the same moment from both getting through.
 */
export async function reserve(
  feature: LimitedFeature,
  clerkUserId: string,
  date: string
): Promise<Reservation> {
  const limit = getDailyLimit(feature);
  if (limit === null) return "untracked";
  const key = counterKey(feature, clerkUserId, date);
  const count = await kvIncr(key, COUNTER_TTL_SECONDS);
  if (count === null) return "untracked"; // KV down: don't block the user
  if (count > limit) {
    await kvDecr(key);
    return "limit_reached";
  }
  return "reserved";
}

/** Gives back a use claimed by reserve (the AI call failed or found nothing). */
export async function release(
  feature: LimitedFeature,
  clerkUserId: string,
  date: string,
  reservation: Reservation
): Promise<void> {
  if (reservation !== "reserved") return;
  await kvDecr(counterKey(feature, clerkUserId, date));
}
