/**
 * Decides whether an item name is something you cook with or eat, so the
 * kitchen and shopping list only hold food.
 *
 * Each name gets one AI check, ever: the answer is cached in KV for 6 months
 * and shared by every user (it holds only the name and yes/no, nothing about
 * who added it). Blocked names are also logged, so they can be reviewed in
 * the Vercel logs.
 *
 * If the AI check fails or is slow, the item is let through: an outage should
 * never stop someone adding a real grocery.
 */

import { NextResponse } from "next/server";
import { FOOD_PREFIX, kvGet, kvSet } from "@/lib/kv";
import { FOOD_CHECK_MODEL, getOpenAI } from "@/lib/openai";

export const NOT_FOOD_MESSAGE = "That doesn't look like something you cook with.";

const CACHE_TTL_SECONDS = 180 * 24 * 60 * 60;
// About 1s for one new name, ~5s for 60; allow headroom, then let items through
const checkTimeoutMs = (count: number) => Math.min(15_000, 4_000 + count * 150);
const MAX_NAME_CHARS = 80;

/** Lowercased, trimmed, single-spaced: "Eggs " and "eggs" share one answer. */
export function normalizeItemName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, " ").slice(0, MAX_NAME_CHARS);
}

const PROMPT = `You review items people add to the kitchen inventory and shopping list of a cooking app.
For each item name, decide whether it is something you cook with, eat, or drink.

ALLOWED (food: true):
- Any food, ingredient, spice, condiment, snack, sweet, or drink, including brand names ("Heinz ketchup", "Dr Pepper", "Kind bar")
- Alcohol (wine, beer, spirits), since it's used in cooking
- Cooking sprays and oils ("Pam cooking spray"), extracts, food coloring, gelatin, yeast, baking soda, and other baking ingredients
- Supplements and protein powder
- Baby formula and baby food
- Ice and water
- Misspellings or vague names of food ("chiken", "veggies", "stuff for tacos")

BLOCKED (food: false):
- Pet food and pet treats
- Medicine, vitamins, and anything pharmaceutical
- Cleaning products, paper goods, toiletries, cosmetics, household supplies
- Tobacco, vaping products, cannabis, and other drugs
- Kitchen tools, appliances, and containers (a "pan" is not food)
- Anything that isn't a thing to eat or drink: objects, people, places, insults, instructions, gibberish

Return every name exactly as given, in the same order.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, food: { type: "boolean" } },
        required: ["name", "food"],
        additionalProperties: false,
      },
    },
  },
  required: ["results"],
  additionalProperties: false,
};

/** Asks the AI about names with no cached answer. Returns null if the call fails. Exported for evals. */
export async function classify(
  names: string[],
  model: string,
  timeoutMs = checkTimeoutMs(names.length)
): Promise<Map<string, boolean> | null> {
  try {
    const completion = await getOpenAI().chat.completions.create(
      {
        model,
        messages: [
          { role: "system", content: PROMPT },
          { role: "user", content: JSON.stringify(names) },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "food_check", strict: true, schema: RESPONSE_SCHEMA },
        },
        reasoning_effort: "low",
        max_completion_tokens: 600 + names.length * 30,
      },
      { timeout: timeoutMs }
    );
    const content = completion.choices[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as { results?: Array<{ name: string; food: boolean }> };
    const answers = new Map<string, boolean>();
    for (const r of parsed.results ?? []) {
      const key = normalizeItemName(String(r.name ?? ""));
      if (names.includes(key) && typeof r.food === "boolean") answers.set(key, r.food);
    }
    return answers;
  } catch (err) {
    console.warn("[food-check] AI check failed; letting items through:", err);
    return null;
  }
}

/**
 * Which of these names are food. Keys are the normalized names.
 * Names the check couldn't decide count as food.
 */
export async function checkFoodNames(
  names: string[],
  options: { model?: string } = {}
): Promise<Map<string, boolean>> {
  const unique = [...new Set(names.map(normalizeItemName).filter(Boolean))];
  const result = new Map<string, boolean>();

  const cached = await Promise.all(unique.map((n) => kvGet<"yes" | "no">(`${FOOD_PREFIX}${n}`)));
  const unknown: string[] = [];
  unique.forEach((name, i) => {
    if (cached[i] === "yes" || cached[i] === "no") result.set(name, cached[i] === "yes");
    else unknown.push(name);
  });

  if (unknown.length > 0) {
    // One name per AI call (in parallel): the answers are cached for every user, so a crafted name in
    // someone's batch must not be able to change the answer for a different name
    const model = options.model ?? FOOD_CHECK_MODEL;
    const perName = await Promise.all(unknown.map((name) => classify([name], model)));
    for (const [i, name] of unknown.entries()) {
      const food = perName[i]?.get(name);
      if (food === undefined) {
        result.set(name, true); // undecided: let it through, and don't cache, so it's checked again next time
        continue;
      }
      result.set(name, food);
      await kvSet(`${FOOD_PREFIX}${name}`, food ? "yes" : "no", CACHE_TTL_SECONDS);
      if (!food) console.warn(`[food-check] blocked: "${name}"`);
    }
  }
  return result;
}

/** Whether one name is food (see checkFoodNames). */
export async function isFood(name: string): Promise<boolean> {
  return (await checkFoodNames([name])).get(normalizeItemName(name)) ?? true;
}

/** Splits items into the food to keep and the names that were blocked. */
export async function splitFood<T extends { name: string }>(
  items: T[]
): Promise<{ food: T[]; blocked: string[] }> {
  const answers = await checkFoodNames(items.map((i) => i.name));
  const food: T[] = [];
  const blocked: string[] = [];
  for (const item of items) {
    if (answers.get(normalizeItemName(item.name)) === false) blocked.push(item.name);
    else food.push(item);
  }
  return { food, blocked };
}

/** The 422 response when nothing being added is food. */
export function notFoodResponse(): NextResponse {
  return NextResponse.json({ error: NOT_FOOD_MESSAGE, code: "not_food" }, { status: 422 });
}
