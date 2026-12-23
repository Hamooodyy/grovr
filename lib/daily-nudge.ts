/**
 * The daily push notification: one short, AI-written line per user from their kitchen and tastes,
 * plus a question to pre-fill the recipe chat when it's tapped. Checked against what they never eat
 * (the same check as recipes); if the AI fails or breaks their diet, a plain message is used instead.
 * Used by /api/cron/daily-nudge and scripts/preview-daily-nudge.ts.
 */

import { getOpenAI, RECIPE_MODEL } from "@/lib/openai";
import { buildDietFilter } from "@/lib/diet-check";
import { DIET_RULES, SAFETY_RULES, type RecipeContext } from "@/lib/recipe-context";

const MAX_MESSAGE = 120;
const MAX_ASK = 80;

export interface DailyNudge {
  /** The notification text */
  message: string;
  /** Pre-filled in the recipe chat when they tap it (they still choose to send it) */
  ask: string;
  /** Whether the AI wrote it, or it's the plain fallback */
  source: "ai" | "fallback";
}

const PROMPT = `You write Grovr's one daily push notification: a friendly nudge to cook, arriving late morning.
Write "message": one sentence, at most ${MAX_MESSAGE} characters, that names one specific dish idea for lunch or
tonight's dinner. If anything in their kitchen is marked [USE TODAY] or [use soon], build the idea around it.
Write "ask": what they'd type to Grovr to get that recipe, at most ${MAX_ASK} characters, first person
(e.g. "Spinach and feta omelette for lunch?").
Voice: a friend who cooks. Plain text, no emoji, no exclamation marks, no em dashes, no "Hey" or "Don't forget".
Never suggest anything they never eat, anything that breaks their restrictions, or anything they're not a fan of.

${DIET_RULES}

${SAFETY_RULES}`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: { message: { type: "string" }, ask: { type: "string" } },
  required: ["message", "ask"],
  additionalProperties: false,
};

/** "spinach" from "- spinach (1 bunch) [use soon]" */
function expiringNames(pantryList: string[]): string[] {
  return pantryList
    .filter((l) => l.includes("[USE TODAY]") || l.includes("[use soon]"))
    .map((l) => l.replace(/^- /, "").replace(/\s*\(.*$/, "").replace(/\s*\[.*$/, "").trim().toLowerCase())
    .filter(Boolean);
}

/** The plain message, used when the AI fails or its idea breaks their diet */
export function fallbackNudge(ctx: RecipeContext): DailyNudge {
  const names = expiringNames(ctx.pantryList).slice(0, 2);
  if (names.length > 0) {
    const list = names.join(" and ");
    return {
      message: `Use your ${list} soon. Tap for lunch or dinner ideas that use ${names.length > 1 ? "them" : "it"} up.`,
      ask: `What can I make with my ${list}?`,
      source: "fallback",
    };
  }
  return {
    message: "Need a lunch or dinner idea? Tap for ideas from what's in your kitchen.",
    ask: "What can I make with what I have?",
    source: "fallback",
  };
}

function userContext(ctx: RecipeContext): string {
  return `THEIR KITCHEN:
${ctx.pantryList.slice(0, 40).join("\n") || "(empty)"}

ABOUT THEM:
${ctx.likes.length ? `- Favorite cuisines: ${ctx.likes.join(", ")}` : ""}
${ctx.dislikes.length ? `- Foods they never eat, e.g. allergies (never include): ${ctx.dislikes.join(", ")}` : ""}
${ctx.restrictions.length ? `- Dietary restrictions (always follow): ${ctx.restrictions.join(", ")}` : ""}
${ctx.notAFan.length ? `- Not a fan of (leave out): ${ctx.notAFan.join(", ")}` : ""}
- Preferred cook time: ${ctx.cookTimes || "no preference"}`;
}

export async function writeDailyNudge(ctx: RecipeContext): Promise<DailyNudge> {
  try {
    const completion = await getOpenAI().chat.completions.create(
      {
        model: RECIPE_MODEL,
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: userContext(ctx) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "daily_nudge", strict: true, schema: RESPONSE_SCHEMA } },
        reasoning_effort: "low",
        max_completion_tokens: 1200,
      },
      { timeout: 20_000 }
    );
    const parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}") as { message?: unknown; ask?: unknown };
    const message = typeof parsed.message === "string" ? parsed.message.trim() : "";
    const ask = typeof parsed.ask === "string" ? parsed.ask.trim() : "";
    if (!message || !ask || message.length > MAX_MESSAGE + 20 || ask.length > MAX_ASK + 20) return fallbackNudge(ctx);

    // Same safety net as recipes: an idea with anything they never eat isn't sent
    const filter = await buildDietFilter({ dislikes: ctx.dislikes, restrictions: ctx.restrictions });
    if (!filter.empty && filter.violations([message, ask]).length > 0) return fallbackNudge(ctx);

    return { message, ask, source: "ai" };
  } catch (err) {
    console.warn("[daily-nudge] AI message failed; sending the plain one:", err);
    return fallbackNudge(ctx);
  }
}
