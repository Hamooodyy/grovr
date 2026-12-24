/**
 * Usage limits for AI features.
 *
 * Daily, per user per local calendar day:
 * - scan: kitchen photo scans, 3/day (roughly one each for fridge, pantry, spices)
 * - chat: recipe chat messages, 30/day
 * - cook: questions asked during Cook mode, 50/day (more generous so nobody runs out mid-recipe)
 * - suggest: "For you" recipe batches, 40/day
 * - details: step-by-step instructions for a chat recipe, 60/day
 * - import: recipes imported from a link, pasted text or a photo, 10/day
 * - importVideo: recipes imported from a saved video, 5/day (separate from import)
 *
 * Per minute, across all AI features: 10 per user and 30 per IP address,
 * so a script (or many fake accounts on one machine) can't burn through
 * a day's budget in seconds.
 *
 * Only successful uses count against the daily limit: routes reserve a slot up
 * front and give it back if the AI call fails.
 *
 * If KV is down, counting falls back to this server instance's memory and an
 * error is logged. That's approximate (Vercel runs several instances) but
 * still stops runaway use, and never blocks a normal user.
 */

import { NextResponse } from "next/server";
import {
  BURST_PREFIX,
  CHAT_PREFIX,
  COOK_PREFIX,
  DAY_PREFIX,
  DETAILS_PREFIX,
  IMPORT_PREFIX,
  IMPORT_VIDEO_PREFIX,
  kvDecr,
  kvGet,
  kvIncr,
  kvSet,
  SCAN_PREFIX,
  SUGGEST_PREFIX,
} from "@/lib/kv";

export type LimitedFeature = "scan" | "chat" | "cook" | "suggest" | "details" | "import" | "importVideo";

const FREE_DAILY_LIMITS: Record<LimitedFeature, number> = {
  scan: 3,
  chat: 30,
  cook: 50,
  suggest: 40,
  details: 60,
  import: 10,
  importVideo: 5,
};

const KEY_PREFIX: Record<LimitedFeature, string> = {
  scan: SCAN_PREFIX,
  chat: CHAT_PREFIX,
  cook: COOK_PREFIX,
  suggest: SUGGEST_PREFIX,
  details: DETAILS_PREFIX,
  import: IMPORT_PREFIX,
  importVideo: IMPORT_VIDEO_PREFIX,
};

/** What the user sees when they've used up a feature for the day. */
const LIMIT_MESSAGES: Record<LimitedFeature, string> = {
  scan: "You've used all of today's photo scans. You can scan again tomorrow.",
  chat: "You've used today's recipe chat messages. You can chat again tomorrow.",
  cook: "You've used today's cooking questions. Your recipe steps are all still here.",
  suggest: "You've seen all of today's recipe ideas. Check back tomorrow for more.",
  details: "You've opened a lot of new recipes today. Steps for new ones will be back tomorrow.",
  import: "You've reached your daily limit. You can import more recipes tomorrow.",
  importVideo: "You've reached today's video limit. You can import more videos tomorrow.",
};

const BURST_PER_USER = 10;
const BURST_PER_IP = 30;

// Counters outlive the day they track by a margin, then expire on their own
const COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60;
const BURST_TTL_SECONDS = 2 * 60;

/**
 * How many uses of a feature this user gets per day; null means unlimited.
 * This is the one place to change when a subscription unlocks unlimited use.
 */
export function getDailyLimit(feature: LimitedFeature): number | null {
  return FREE_DAILY_LIMITS[feature];
}

// ── Counting, with an in-memory fallback when KV is down ──

const memory = new Map<string, { count: number; expiresAt: number }>();
let lastOutageLog = 0;

function logOutage() {
  // Loud, but at most once a minute per instance so it doesn't flood the logs
  if (Date.now() - lastOutageLog < 60_000) return;
  lastOutageLog = Date.now();
  console.error("[limits] KV unavailable: counting usage in memory on this instance");
}

function memoryGet(key: string): number | null {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.count;
}

function memoryIncr(key: string, ttlSeconds: number): number {
  if (memory.size > 10_000) {
    const now = Date.now();
    for (const [k, v] of memory) if (v.expiresAt < now) memory.delete(k);
  }
  const count = (memoryGet(key) ?? 0) + 1;
  memory.set(key, { count, expiresAt: memory.get(key)?.expiresAt ?? Date.now() + ttlSeconds * 1000 });
  return count;
}

function memoryDecr(key: string) {
  const entry = memory.get(key);
  if (entry) entry.count = Math.max(0, entry.count - 1);
}

/** Adds 1 to a counter; says whether KV or this instance's memory counted it. */
async function countUp(key: string, ttlSeconds: number): Promise<{ count: number; inMemory: boolean }> {
  const count = await kvIncr(key, ttlSeconds);
  if (count !== null) return { count, inMemory: false };
  logOutage();
  return { count: memoryIncr(key, ttlSeconds), inMemory: true };
}

// ── Which day it is for this user ──

/** Today's date (YYYY-MM-DD) in UTC, offset by some number of days. */
function utcDate(offsetDays = 0): string {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The user's local date as sent by the app, if it's believable: within a day
 * of the server's UTC date (covers every time zone). Otherwise the UTC date.
 */
function plausibleDate(localDate: unknown): string {
  if (typeof localDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return utcDate();
  return localDate >= utcDate(-1) && localDate <= utcDate(1) ? localDate : utcDate();
}

/**
 * The date a user's daily counters are kept under.
 * Remembers the latest date the user has sent and never goes back from it,
 * so switching between yesterday, today and tomorrow can't reset the counters.
 * Someone flying west may wait a few extra hours for their reset; that's the trade-off.
 */
export async function resolveUserDate(clerkUserId: string, localDate: unknown): Promise<string> {
  const key = `${DAY_PREFIX}${clerkUserId}`;
  const { date, save } = chooseUserDate(await kvGet<string>(key), localDate);
  if (save) await kvSet(key, date, COUNTER_TTL_SECONDS);
  return date;
}

/** The date decision behind resolveUserDate, given the stored date; exported for tests. */
export function chooseUserDate(stored: string | null, localDate: unknown): { date: string; save: boolean } {
  // Ignore a stored date that is no longer plausible (e.g. left over from long ago)
  const latest = stored && stored >= utcDate(-1) ? stored : null;
  // No date sent (older app versions): use the user's current day without moving it,
  // so a UTC date that's already "tomorrow" doesn't start their next day early
  if (typeof localDate !== "string") return { date: latest ?? utcDate(), save: false };
  const requested = plausibleDate(localDate);
  if (latest && latest >= requested) return { date: latest, save: false };
  return { date: requested, save: true };
}

// ── Daily quota ──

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
  const key = counterKey(feature, clerkUserId, date);
  const used = Number((await kvGet<number>(key)) ?? memoryGet(key) ?? 0);
  return { limit, used, remaining: Math.max(0, limit - used) };
}

/**
 * - reserved / reserved_in_memory: one of today's uses was claimed
 *   (give it back with release if the request fails)
 * - untracked: unlimited user, so nothing was counted
 * - limit_reached: none left today
 * - too_fast: too many AI requests in the last minute from this user or IP
 */
export type Reservation = "reserved" | "reserved_in_memory" | "untracked" | "limit_reached" | "too_fast";

/** The caller's IP address, as reported by Vercel's proxy. */
export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || null;
}

/**
 * Checks the per-minute limits, then claims one use for today.
 * Claiming before the work (rather than checking, then counting) stops
 * two requests sent at the same moment from both getting through.
 */
export async function reserve(
  feature: LimitedFeature,
  clerkUserId: string,
  date: string,
  ip: string | null
): Promise<Reservation> {
  const minute = Math.floor(Date.now() / 60_000);
  const userBurst = await countUp(`${BURST_PREFIX}user:${clerkUserId}:${minute}`, BURST_TTL_SECONDS);
  if (userBurst.count > BURST_PER_USER) return "too_fast";
  if (ip) {
    const ipBurst = await countUp(`${BURST_PREFIX}ip:${ip}:${minute}`, BURST_TTL_SECONDS);
    if (ipBurst.count > BURST_PER_IP) return "too_fast";
  }

  const limit = getDailyLimit(feature);
  if (limit === null) return "untracked";
  const key = counterKey(feature, clerkUserId, date);
  const { count, inMemory } = await countUp(key, COUNTER_TTL_SECONDS);
  if (count > limit) {
    if (inMemory) memoryDecr(key);
    else await kvDecr(key);
    return "limit_reached";
  }
  return inMemory ? "reserved_in_memory" : "reserved";
}

/** Gives back a use claimed by reserve (the AI call failed or found nothing). */
export async function release(
  feature: LimitedFeature,
  clerkUserId: string,
  date: string,
  reservation: Reservation
): Promise<void> {
  const key = counterKey(feature, clerkUserId, date);
  if (reservation === "reserved") await kvDecr(key);
  else if (reservation === "reserved_in_memory") memoryDecr(key);
}

/** The 429 response for a reservation that was turned down, or null if it went through. */
export function limitResponse(feature: LimitedFeature, reservation: Reservation): NextResponse | null {
  if (reservation === "limit_reached") {
    return NextResponse.json({ error: LIMIT_MESSAGES[feature], code: "limit_reached" }, { status: 429 });
  }
  if (reservation === "too_fast") {
    return NextResponse.json(
      { error: "You're going a little fast. Try again in a minute.", code: "too_fast" },
      { status: 429 }
    );
  }
  return null;
}
