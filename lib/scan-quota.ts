/**
 * Daily limit for kitchen photo scans.
 *
 * Free users get 3 scans per day (roughly one each for fridge, pantry, spices),
 * counted per user per local calendar day. Only successful scans count: the
 * scan route reserves a slot up front and gives it back if analysis fails.
 *
 * If KV is unavailable we let the scan through rather than block the user.
 */

import { kvDecr, kvGet, kvIncr, SCAN_PREFIX } from "@/lib/kv";

export const FREE_DAILY_SCANS = 3;

// Counters outlive the day they track by a margin, then expire on their own
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;

/**
 * How many scans this user gets per day; null means unlimited.
 * This is the one place to change when a subscription unlocks unlimited scans.
 */
export function getDailyScanLimit(): number | null {
  return FREE_DAILY_SCANS;
}

/**
 * The user's local date (YYYY-MM-DD), as sent by the app.
 * Only accepted within a day of the server's UTC date, so changing the
 * date sent can't be used to get extra scans; otherwise the UTC date is used.
 */
export function resolveScanDate(localDate: unknown): string {
  const utc = new Date().toISOString().slice(0, 10);
  if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return utc;
  const diffDays = Math.abs(Date.parse(localDate) - Date.parse(utc)) / 86_400_000;
  return diffDays <= 1 ? localDate : utc;
}

function counterKey(clerkUserId: string, date: string): string {
  return `${SCAN_PREFIX}${clerkUserId}:${date}`;
}

export interface ScanQuota {
  limit: number | null; // null = unlimited
  used: number;
  remaining: number | null; // null = unlimited
}

export async function getScanQuota(clerkUserId: string, date: string): Promise<ScanQuota> {
  const limit = getDailyScanLimit();
  if (limit === null) return { limit: null, used: 0, remaining: null };
  const used = Number((await kvGet<number>(counterKey(clerkUserId, date))) ?? 0);
  return { limit, used, remaining: Math.max(0, limit - used) };
}

/**
 * - reserved: one of today's scans was claimed (give it back with releaseScan if the scan fails)
 * - untracked: unlimited user, or KV is down, so nothing was counted
 * - limit_reached: no scans left today
 */
export type ScanReservation = "reserved" | "untracked" | "limit_reached";

/**
 * Claims one scan for today.
 * Claiming before the scan (rather than checking, then counting) stops
 * two scans sent at the same moment from both getting through.
 */
export async function reserveScan(clerkUserId: string, date: string): Promise<ScanReservation> {
  const limit = getDailyScanLimit();
  if (limit === null) return "untracked";
  const key = counterKey(clerkUserId, date);
  const count = await kvIncr(key, COUNTER_TTL_SECONDS);
  if (count === null) return "untracked"; // KV down: don't block the user
  if (count > limit) {
    await kvDecr(key);
    return "limit_reached";
  }
  return "reserved";
}

/** Gives back a scan claimed by reserveScan (analysis failed or found nothing). */
export async function releaseScan(
  clerkUserId: string,
  date: string,
  reservation: ScanReservation
): Promise<void> {
  if (reservation !== "reserved") return;
  await kvDecr(counterKey(clerkUserId, date));
}
