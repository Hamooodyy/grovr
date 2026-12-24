/**
 * lib/kv.ts
 *
 * Thin wrapper around Vercel KV (Upstash Redis) for typed cache operations.
 *
 * Env vars (auto-injected by Vercel when KV store is linked):
 *   KV_REST_API_URL, KV_REST_API_TOKEN
 */

import { kv } from "@vercel/kv";

// Key prefixes
export const RECIPES_PREFIX = "recipes:";
export const GEO_PREFIX = "geo:";
export const SCAN_PREFIX = "scan:";
export const CHAT_PREFIX = "chat:";
export const COOK_PREFIX = "cook:";
export const SUGGEST_PREFIX = "suggest:";
export const DETAILS_PREFIX = "details:";
export const IMPORT_PREFIX = "import:";
export const IMPORT_VIDEO_PREFIX = "importvideo:";
/** Per-minute request counters (per user and per IP) */
export const BURST_PREFIX = "burst:";
/** The latest local date each user has sent, so it can't be moved backward */
export const DAY_PREFIX = "day:";
/** Cached "is this item food?" answers, by item name (shared by all users) */
export const FOOD_PREFIX = "food:";
/** Cached ingredient lists for "don't eat" entries with no fixed list (shared by all users) */
export const DIET_PREFIX = "diet:";
/** Saved recipe steps, keyed by a hash of the whole steps prompt (recipe + what they don't eat) */
export const STEPS_PREFIX = "steps:";
/** AI answers { days, needsFridge }, keyed by "<area>:<food name>" (shared by all users) */
export const SHELF_PREFIX = "shelf:v3:";

export async function kvGet<T>(key: string): Promise<T | null> {
  try {
    return await kv.get<T>(key);
  } catch (err) {
    console.warn(`[kv] get failed for key "${key}":`, err);
    return null;
  }
}

/** Many keys in ONE cache command (Upstash counts commands, so N separate gets cost N). Nulls when KV is down. */
export async function kvGetMany<T>(keys: string[]): Promise<Array<T | null>> {
  if (keys.length === 0) return [];
  try {
    return await kv.mget<T[]>(...keys);
  } catch (err) {
    console.warn(`[kv] mget failed for ${keys.length} keys:`, err);
    return keys.map(() => null);
  }
}

export async function kvSet<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<void> {
  try {
    await kv.set(key, value, { ex: ttlSeconds });
  } catch (err) {
    console.warn(`[kv] set failed for key "${key}":`, err);
  }
}

/**
 * Atomically adds 1 to a counter and returns the new value.
 * The expiry is set when the counter is first created.
 * Returns null if KV is unavailable.
 */
export async function kvIncr(key: string, ttlSeconds: number): Promise<number | null> {
  try {
    const value = await kv.incr(key);
    if (value === 1) await kv.expire(key, ttlSeconds);
    return value;
  } catch (err) {
    console.warn(`[kv] incr failed for key "${key}":`, err);
    return null;
  }
}

/** Atomically subtracts 1 from a counter. */
export async function kvDecr(key: string): Promise<void> {
  try {
    await kv.decr(key);
  } catch (err) {
    console.warn(`[kv] decr failed for key "${key}":`, err);
  }
}
