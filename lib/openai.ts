/**
 * The one OpenAI client the server uses, plus the model each feature runs on.
 * Change a model here and every route and eval script picks it up.
 */

import OpenAI from "openai";

/** Text model for recipe suggestions, recipe chat, recipe steps and Cook mode questions. */
export const RECIPE_MODEL = "gpt-6-luna";

/**
 * Vision model for kitchen photo scans. Picked over gpt-6-luna after a 51-photo eval (Dec 2026):
 * Sol found far more items with specific names (Luna found 2 of ~60 jars in one spice photo),
 * at ~16-18s and roughly 3-5¢ per scan. Re-run scripts/eval-kitchen-scan.ts before changing it.
 */
export const SCAN_MODEL = "gpt-6.1-sol";

let client: OpenAI | null = null;

/**
 * Created on first use, not when the file loads, so builds and scripts that
 * load their env vars later don't fail on a missing API key.
 */
export function getOpenAI(): OpenAI {
  client ??= new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    // One attempt that finishes before Vercel's 60s limit (SDK retries would overrun it)
    timeout: 55000,
    maxRetries: 0,
  });
  return client;
}

/**
 * Small, fast model for the "is this item food?" check. Got 64/64 on a test list of foods,
 * gray areas and non-food (Dec 2026), at ~1s per new name vs ~2s for gpt-6-luna.
 */
export const FOOD_CHECK_MODEL = "gpt-5.4-nano";

/** OpenAI's moderation check (free), run on chat messages and replies. */
export const MODERATION_MODEL = "omni-moderation-latest";
