/**
 * How long a kitchen item stays good, and whether it needs the fridge, by food type and where it's stored.
 * Shelf life: the fixed lists in lib/freshness.ts (known items, condiments) → a cached AI estimate → the area default.
 * Needs the fridge: the AI's answer only. The keyword lists would wrongly flag bananas or tomatoes in the
 * pantry, so when the AI can't answer, nothing is flagged.
 * Each new name gets its own AI call (run in parallel), so one item can't sway another's cached answer.
 * Answers are cached per name and area (KV for 180 days, plus memory when KV isn't set up, e.g. local runs).
 * Raw meat, poultry, fish and dairy also get a fixed floor (perishableFloor), whatever the AI says.
 */

import { FOOD_CHECK_MODEL, getOpenAI } from "@/lib/openai";
import { getShelfLifeDays, knownShelfLifeDays } from "@/lib/freshness";
import { kvGetMany, kvSet, SHELF_PREFIX } from "@/lib/kv";
import type { PantryCategory } from "@/lib/types";

const CACHE_TTL_SECONDS = 180 * 24 * 60 * 60;
const MIN_DAYS = 1;
const MAX_DAYS = 1825; // 5 years
const MAX_NAME = 80;

const AREA_WORDS: Record<PantryCategory, string> = {
  fridge: "fridge",
  pantry: "pantry (room temperature)",
  spice: "spice rack",
};

const PROMPT = `You estimate how long foods stay good in a home kitchen, and which ones must be kept cold.
For each item:
- "days": the typical number of days it stays good stored where it says, counting from the day it's bought.
  Items in the pantry or spice rack are usually unopened: canned goods, sealed jars and bottles, water and dry goods
  keep for their unopened shelf life. Jars, bottles and condiments in the fridge are usually opened: count from opening.
  Fresh produce keeps for its fresh life wherever it's stored. Give an everyday estimate, not the longest possible.
  Examples: sriracha (fridge) 180, salsa (fridge) 7, salsa (pantry) 365, applesauce (pantry) 365, bottled water (pantry) 730,
  fresh spinach (fridge) 5, milk (fridge) 7, cheddar cheese (fridge) 28, dried pasta (pantry) 730, bananas (pantry) 5,
  snap peas (pantry) 3, ground cumin (spice rack) 1095.
- "needsFridge": true only if this food, as normally bought, has to be kept in the fridge or freezer: raw meat, poultry
  and fish, milk, yogurt, cheese, eggs, tofu, deli meat, leafy greens, berries, fresh herbs, cut fruit, snap peas,
  leftovers, frozen foods. False for shelf-stable foods, sealed jars, cans and bottles, and produce that's fine at room
  temperature (bananas, potatoes, onions, garlic, tomatoes, whole citrus, apples, avocados).
  Condiments sold unrefrigerated are false even though you refrigerate them once opened:
  mayonnaise false, ketchup false, mustard false, sriracha false, salad dressing false, jam false.
Return every item, with its name and area exactly as given.`;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          area: { type: "string" },
          days: { type: "number" },
          needsFridge: { type: "boolean" },
        },
        required: ["name", "area", "days", "needsFridge"],
        additionalProperties: false,
      },
    },
  },
  required: ["results"],
  additionalProperties: false,
};

// The floor: foods where a wrong answer is a food-safety problem. Only ever makes estimates more cautious.
const RAW_PROTEIN = ["chicken", "beef", "steak", "pork", "turkey", "lamb", "veal", "ground meat", "sausage", "bacon",
  "salmon", "tuna steak", "cod", "tilapia", "shrimp", "scallop", "fish fillet", "crab", "lobster", "deli"];
const DAIRY = ["milk", "yogurt", "cheese", "cream", "egg"];
/** Shelf-stable forms that contain those words ("chicken broth", "coconut milk", "canned salmon") */
const SHELF_STABLE = ["canned", "can of", "broth", "stock", "bouillon", "soup", "powder", "dried", "dry ", "jerky",
  "evaporated", "condensed", "shelf", "cracker", "chip", "mac and", "boxed", "coconut", "almond", " oat ", " soy ",
  "rice milk", "chocolate", "peanut", "butternut", "cocoa", "cream of", "creamer", "ice cream", "eggplant", "noodle",
  "seasoning", "spice", "sauce", "flavor", "grated parmesan"];

/** Raw protein or dairy (not a shelf-stable form): always needs the fridge, with a capped shelf life. */
export function perishableFloor(name: string): { maxDays: number } | null {
  const n = ` ${normalize(name)} `;
  if (SHELF_STABLE.some((w) => n.includes(w))) return null;
  if (RAW_PROTEIN.some((w) => n.includes(w))) return { maxDays: 7 };
  if (DAIRY.some((w) => n.includes(w))) return { maxDays: 60 };
  return null;
}

export interface ShelfLife {
  days: number;
  /** True when the AI says it has to be kept cold; null when unknown (AI unavailable) */
  needsFridge: boolean | null;
}

interface CachedAnswer {
  days: number;
  needsFridge: boolean;
}

const memory = new Map<string, CachedAnswer>();

const normalize = (name: string) => name.toLowerCase().trim().replace(/\s+/g, " ").slice(0, MAX_NAME);
const keyOf = (name: string, category: PantryCategory) => `${category}:${normalize(name)}`;
const clampDays = (n: number) => Math.min(MAX_DAYS, Math.max(MIN_DAYS, Math.round(n)));
const isAnswer = (v: unknown): v is CachedAnswer =>
  !!v && typeof v === "object" && typeof (v as CachedAnswer).days === "number" && typeof (v as CachedAnswer).needsFridge === "boolean";

export interface ShelfLifeItem {
  name: string;
  category: PantryCategory;
}

/** Asks the AI about items with no cached answer. Returns null if the call fails. */
async function askAI(items: ShelfLifeItem[]): Promise<Map<string, CachedAnswer> | null> {
  try {
    const completion = await getOpenAI().chat.completions.create(
      {
        model: FOOD_CHECK_MODEL,
        messages: [
          { role: "system", content: PROMPT },
          {
            role: "user",
            content: JSON.stringify(items.map((i) => ({ name: normalize(i.name), area: AREA_WORDS[i.category] }))),
          },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: "shelf_life", strict: true, schema: RESPONSE_SCHEMA },
        },
        reasoning_effort: "low",
        max_completion_tokens: 600 + items.length * 50,
      },
      { timeout: 8000 }
    );
    const content = completion.choices[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as {
      results?: Array<{ name: string; area: string; days: number; needsFridge: boolean }>;
    };
    const areaOf = Object.fromEntries(Object.entries(AREA_WORDS).map(([k, v]) => [v, k as PantryCategory]));
    const answers = new Map<string, CachedAnswer>();
    for (const r of parsed.results ?? []) {
      const category = areaOf[r.area];
      if (!category || typeof r.days !== "number" || !Number.isFinite(r.days) || typeof r.needsFridge !== "boolean") continue;
      answers.set(keyOf(String(r.name), category), { days: clampDays(r.days), needsFridge: r.needsFridge });
    }
    return answers;
  } catch (err) {
    console.warn("[shelf-life] AI estimate failed; using the fixed rules:", err);
    return null;
  }
}

/**
 * Shelf life and fridge need for each item, keyed by shelfLifeKey(name, category).
 * Never throws: anything the AI can't answer gets the fixed rules and no fridge flag.
 */
export async function estimateShelfLives(items: ShelfLifeItem[]): Promise<Map<string, ShelfLife>> {
  const unique = new Map<string, ShelfLifeItem>();
  for (const item of items) {
    const name = normalize(item.name);
    if (name) unique.set(keyOf(name, item.category), { name, category: item.category });
  }

  // The AI's answers: memory, then KV, then one AI call for the rest
  const answers = new Map<string, CachedAnswer>();
  const notInMemory: Array<[string, ShelfLifeItem]> = [];
  for (const [key, item] of unique) {
    const hit = memory.get(key);
    if (hit) answers.set(key, hit);
    else notInMemory.push([key, item]);
  }
  // One cache command for all of them: the kitchen reloads every 10 seconds while open
  const cached = await kvGetMany<unknown>(notInMemory.map(([key]) => `${SHELF_PREFIX}${key}`));
  const unknown: Array<[string, ShelfLifeItem]> = [];
  notInMemory.forEach(([key, item], i) => {
    const hit = cached[i];
    if (isAnswer(hit)) {
      answers.set(key, hit);
      memory.set(key, hit);
    } else {
      unknown.push([key, item]);
    }
  });
  if (unknown.length > 0) {
    // One item per AI call (in parallel): answers are cached for every user, so a crafted name in
    // someone's batch must not be able to change the answer for a different food
    await Promise.all(
      unknown.map(async ([key, item]) => {
        const answer = (await askAI([item]))?.get(key);
        if (!answer) return;
        answers.set(key, answer);
        memory.set(key, answer);
        await kvSet(`${SHELF_PREFIX}${key}`, answer, CACHE_TTL_SECONDS);
      })
    );
  }

  // Days: a known item or condiment wins (tested lists), then the AI, then the area default.
  // Raw meat, poultry, fish and dairy then get the floor: always "needs the fridge", and never a long date.
  const result = new Map<string, ShelfLife>();
  for (const [key, item] of unique) {
    const answer = answers.get(key);
    const days = knownShelfLifeDays(item.name) ?? answer?.days ?? getShelfLifeDays(item.name, item.category);
    const floor = perishableFloor(item.name);
    result.set(key, {
      days: floor ? Math.min(days, floor.maxDays) : days,
      needsFridge: floor ? true : (answer?.needsFridge ?? null),
    });
  }
  return result;
}

/** The key estimateShelfLives uses for an item. */
export function shelfLifeKey(name: string, category: PantryCategory): string {
  return keyOf(name, category);
}

/** Shelf life in days for one item. */
export async function estimateShelfLife(name: string, category: PantryCategory): Promise<number> {
  const found = (await estimateShelfLives([{ name, category }])).get(keyOf(name, category));
  return found?.days ?? getShelfLifeDays(normalize(name), category);
}
