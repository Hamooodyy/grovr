/**
 * Makes sure we never recommend a recipe with something the user doesn't eat:
 * anything on their "foods you don't eat" list (onboarding) and their dietary
 * restrictions (Profile chips).
 *
 * People write categories ("shellfish", "gluten", "dairy"), not ingredients, so
 * each entry becomes the ingredients it rules out:
 * - common allergens and diets use the fixed lists below (reviewed by hand,
 *   including hidden ones like pesto for nuts or soy sauce for gluten)
 * - anything else ("cilantro", "nightshades") is expanded once by a small AI
 *   model and cached in KV for every user
 *
 * The prompts already tell the AI the rules; this checks what it returns.
 */

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userFoodPreferences } from "@/lib/db/schema";
import { DIET_PREFIX, kvGet, kvSet } from "@/lib/kv";
import { ensureHousehold } from "@/lib/households";
import { FOOD_CHECK_MODEL, getOpenAI } from "@/lib/openai";

interface Rule {
  /** What the user wrote, for logs and retry notes */
  label: string;
  keywords: string[];
  /** Phrases that contain a keyword but are fine (e.g. "peanut butter" for dairy) */
  exceptions?: string[];
}

// ── Fixed lists for common allergens and diets ──

const SHELLFISH = [
  "shellfish", "shrimp", "prawn", "crab", "lobster", "crawfish", "crayfish", "scallop", "clam",
  "mussel", "oyster", "squid", "calamari", "octopus", "langoustine", "imitation crab",
];
const FISH = [
  "fish", "salmon", "tuna", "cod", "tilapia", "halibut", "trout", "anchovy", "anchovies", "sardine",
  "mackerel", "sea bass", "snapper", "swordfish", "mahi mahi", "catfish", "haddock", "pollock",
  "fish sauce", "worcestershire", "caesar dressing", "bonito", "dashi", "caviar", "roe",
];
const TREE_NUTS = [
  "almond", "walnut", "pecan", "cashew", "pistachio", "hazelnut", "macadamia", "brazil nut",
  "pine nut", "chestnut", "nut", "nuts", "nut butter", "pesto", "praline", "marzipan", "nutella",
  "frangipane", "amaretto",
];
const PEANUTS = ["peanut", "peanuts", "groundnut", "satay"];
const DAIRY = [
  "milk", "butter", "cheese", "cream", "yogurt", "yoghurt", "ghee", "whey", "casein", "buttermilk",
  "sour cream", "ice cream", "half and half", "creme fraiche", "custard", "paneer", "parmesan",
  "mozzarella", "cheddar", "ricotta", "feta", "mascarpone", "brie", "gouda", "provolone", "queso",
  "gruyere", "cheesecake", "alfredo", "bechamel", "condensed milk", "evaporated milk",
];
const DAIRY_OK = [
  "coconut milk", "coconut cream", "oat milk", "almond milk", "soy milk", "rice milk", "cashew milk",
  "peanut butter", "almond butter", "cashew butter", "nut butter", "sunflower butter", "seed butter",
  "cocoa butter", "apple butter", "cream of tartar", "cream of coconut",
];
const EGG = ["egg", "eggs", "mayonnaise", "mayo", "meringue", "aioli", "egg noodles", "hollandaise"];
const GLUTEN = [
  "wheat", "flour", "bread", "breadcrumbs", "panko", "pasta", "spaghetti", "linguine", "fettuccine",
  "penne", "macaroni", "lasagna", "orzo", "noodles", "udon", "ramen", "couscous", "barley", "rye",
  "bulgur", "farro", "semolina", "seitan", "soy sauce", "beer", "tortilla", "pita", "naan",
  "croutons", "cracker", "crackers", "pie crust", "puff pastry", "phyllo", "malt", "bun", "buns",
  "bagel", "biscuit", "pizza dough", "cornbread", "breadcrumb", "flatbread", "baguette", "brioche",
];
const GLUTEN_OK = [
  "almond flour", "rice flour", "coconut flour", "corn flour", "cornflour", "tapioca flour",
  "chickpea flour", "cassava flour", "corn tortilla", "corn tortillas", "rice noodles",
  "glass noodles", "zucchini noodles", "rice paper", "chickpea pasta", "lentil pasta", "rice pasta",
];
const SOY = ["soy", "soya", "tofu", "tempeh", "edamame", "miso", "soy sauce", "tamari"];
const SESAME = ["sesame", "tahini", "furikake", "za'atar", "halva"];
const PORK = [
  "pork", "bacon", "ham", "prosciutto", "pancetta", "chorizo", "salami", "pepperoni", "lard",
  "pork sausage", "guanciale", "pork rinds", "gelatin",
];
const MEAT = [
  "chicken", "beef", "lamb", "turkey", "duck", "veal", "venison", "goat", "steak", "sausage",
  "ground beef", "meatball", "meatballs", "chicken broth", "chicken stock", "beef broth",
  "beef stock", "bone broth", "meat", ...PORK,
];
const VEG_OK = ["vegetable broth", "vegetable stock", "mushroom broth", "plant based", "meatless", "beyond meat", "impossible"];
const ALCOHOL = [
  "wine", "beer", "rum", "vodka", "bourbon", "whiskey", "whisky", "brandy", "sake", "mirin", "sherry",
  "tequila", "gin", "liqueur", "cognac", "vermouth", "marsala", "port wine",
];
const KETO = [
  "sugar", "flour", "rice", "pasta", "bread", "potato", "potatoes", "noodles", "tortilla", "oats",
  "honey", "maple syrup", "corn", "quinoa", "couscous", "cornstarch",
];
const KETO_OK = ["cauliflower rice", "almond flour", "coconut flour", "sugar free"];

/** Phrases saying a product is made without something ("dairy-free butter"): never a violation. */
const FREE_FROM = /\b(?:dairy|gluten|egg|nut|soy|sugar|grain|wheat|lactose|meat) free(?: [a-z']+){0,2}|\b(?:vegan|plant based)(?: [a-z']+){0,2}/g;

/** Known entries, by the words people use (lowercase, singular where it matters). */
const KNOWN: Record<string, Omit<Rule, "label">[]> = {
  shellfish: [{ keywords: SHELLFISH }],
  shrimp: [{ keywords: SHELLFISH }],
  fish: [{ keywords: FISH }],
  seafood: [{ keywords: SHELLFISH }, { keywords: FISH }],
  nut: [{ keywords: TREE_NUTS }, { keywords: PEANUTS }],
  "tree nut": [{ keywords: TREE_NUTS }],
  peanut: [{ keywords: PEANUTS }],
  dairy: [{ keywords: DAIRY, exceptions: DAIRY_OK }],
  milk: [{ keywords: DAIRY, exceptions: DAIRY_OK }],
  lactose: [{ keywords: DAIRY, exceptions: DAIRY_OK }],
  cheese: [{ keywords: DAIRY, exceptions: DAIRY_OK }],
  egg: [{ keywords: EGG }],
  gluten: [{ keywords: GLUTEN, exceptions: GLUTEN_OK }],
  wheat: [{ keywords: GLUTEN, exceptions: GLUTEN_OK }],
  soy: [{ keywords: SOY }],
  sesame: [{ keywords: SESAME }],
  pork: [{ keywords: PORK }],
  meat: [{ keywords: MEAT, exceptions: VEG_OK }],
  "red meat": [{ keywords: ["beef", "lamb", "veal", "venison", "goat", "steak", "ground beef", ...PORK] }],
  alcohol: [{ keywords: ALCOHOL }],
  // Profile restriction chips
  vegetarian: [{ keywords: [...MEAT, ...FISH, ...SHELLFISH], exceptions: VEG_OK }],
  vegan: [
    { keywords: [...MEAT, ...FISH, ...SHELLFISH], exceptions: VEG_OK },
    { keywords: DAIRY, exceptions: DAIRY_OK },
    { keywords: EGG },
    { keywords: ["honey"] },
  ],
  "gluten-free": [{ keywords: GLUTEN, exceptions: GLUTEN_OK }],
  "dairy-free": [{ keywords: DAIRY, exceptions: DAIRY_OK }],
  "nut-free": [{ keywords: TREE_NUTS }, { keywords: PEANUTS }],
  keto: [{ keywords: KETO, exceptions: KETO_OK }],
  // Kosher's meat-and-dairy rule can't be checked by ingredient; this covers what can
  halal: [{ keywords: PORK }, { keywords: ALCOHOL }],
  kosher: [{ keywords: PORK }, { keywords: SHELLFISH }],
};

// ── Text matching ──

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[-_/]+/g, " ")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A whole word or phrase, allowing a plural ("egg" matches "eggs", not "eggplant"). */
function wordPattern(keyword: string): RegExp {
  return new RegExp(`(?<![a-z'])${escape(normalize(keyword))}(?:s|es)?(?![a-z])`);
}

/** Terms people type: "No dairy", "Nuts", "Gluten-free" → a key for KNOWN. */
function termKey(raw: string): string {
  const t = normalize(raw).replace(/^(?:no|non|avoid|allergic to|allergy to|i don't eat)\s+/, "");
  if (KNOWN[t]) return t;
  const hyphen = t.replace(/ free$/, "-free");
  if (KNOWN[hyphen]) return hyphen;
  for (const suffix of [/ies$/, /es$/, /s$/, / allergy$/, / products$/]) {
    const base = t.replace(suffix, suffix.source === "ies$" ? "y" : "");
    if (KNOWN[base]) return base;
  }
  return t;
}

// ── Anything else: AI expansion, cached ──

const EXPANSION_TTL_SECONDS = 180 * 24 * 60 * 60;

async function expandTerm(term: string): Promise<string[]> {
  const key = `${DIET_PREFIX}${term}`;
  const cached = await kvGet<string[]>(key);
  if (Array.isArray(cached)) return cached;
  try {
    const completion = await getOpenAI().chat.completions.create(
      {
        model: FOOD_CHECK_MODEL,
        messages: [
          {
            role: "system",
            content:
              "Someone doesn't eat the food named below. List up to 40 lowercase grocery ingredient names a home recipe would contain if it contained it: the food itself, its common forms, products made from it, and every common variety or type by its bare name as recipes write it (for mushrooms: shiitake, portobello, cremini, porcini, enoki, truffle). Only ingredients, no dishes.",
          },
          { role: "user", content: term },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "diet_expansion",
            strict: true,
            schema: {
              type: "object",
              properties: { ingredients: { type: "array", items: { type: "string" } } },
              required: ["ingredients"],
              additionalProperties: false,
            },
          },
        },
        reasoning_effort: "low",
        max_completion_tokens: 1200,
      },
      { timeout: 6000 }
    );
    const parsed = JSON.parse(completion.choices[0]?.message?.content ?? "{}") as { ingredients?: unknown };
    const list = Array.isArray(parsed.ingredients)
      ? parsed.ingredients.filter((s): s is string => typeof s === "string" && s.trim().length > 1).slice(0, 40)
      : [];
    const keywords = [...new Set([term, ...list.map(normalize)])];
    await kvSet(key, keywords, EXPANSION_TTL_SECONDS);
    return keywords;
  } catch (err) {
    // Still match the word itself; just not its related ingredients this time
    console.warn(`[diet-check] couldn't expand "${term}":`, err);
    return [term];
  }
}

// ── The filter ──

export interface DietLists {
  dislikes: string[];
  restrictions: string[];
}

export interface DietFilter {
  /** No rules: nothing to check */
  empty: boolean;
  /** Labels of the user's entries that this text breaks (empty: fine) */
  violations(texts: string[]): string[];
}

/**
 * The "never eat" list and restrictions of the person's whole household (everyone's entries,
 * combined), straight from the database: a recipe has to work for everyone at the table.
 */
export async function loadDietLists(profileId: number): Promise<DietLists> {
  const householdId = await ensureHousehold(profileId);
  const prefs = await db.select().from(userFoodPreferences).where(eq(userFoodPreferences.householdId, householdId));
  const unique = (type: string) => [
    ...new Map(prefs.filter((p) => p.type === type).map((p) => [p.preference.trim().toLowerCase(), p.preference.trim()])).values(),
  ];
  return { dislikes: unique("dislike"), restrictions: unique("restriction") };
}

export async function buildDietFilter(lists: DietLists): Promise<DietFilter> {
  const entries = [...new Set([...lists.dislikes, ...lists.restrictions].map((e) => e.trim()).filter(Boolean))];
  const rules: Array<Rule & { patterns: RegExp[]; exceptionText: string[] }> = [];

  for (const label of entries) {
    const key = termKey(label);
    const known = KNOWN[key];
    const parts = known ?? [{ keywords: await expandTerm(key) }];
    for (const part of parts) {
      rules.push({
        label,
        keywords: part.keywords,
        exceptions: part.exceptions,
        patterns: part.keywords.map(wordPattern),
        exceptionText: (part.exceptions ?? []).map(normalize),
      });
    }
  }

  return {
    empty: rules.length === 0,
    violations(texts: string[]) {
      const base = normalize(texts.join(" | ")).replace(FREE_FROM, " ");
      const hit = new Set<string>();
      for (const rule of rules) {
        let text = base;
        for (const ok of rule.exceptionText) text = text.split(ok).join(" ");
        if (rule.patterns.some((p) => p.test(text))) hit.add(rule.label);
      }
      return [...hit];
    },
  };
}

/** Labels a recipe breaks, checking its ingredient names (and steps, if it has them). */
export function recipeViolations(
  filter: DietFilter,
  recipe: { ingredients?: Array<{ name?: unknown }>; instructions?: unknown }
): string[] {
  const names = (recipe.ingredients ?? []).map((i) => (typeof i?.name === "string" ? i.name : ""));
  const steps = Array.isArray(recipe.instructions)
    ? recipe.instructions.filter((s): s is string => typeof s === "string")
    : [];
  return filter.violations([...names, ...steps]);
}

/** Told to the AI when its first answer broke the user's list. */
export function dietRetryNote(labels: string[]): string {
  return `IMPORTANT: Your previous answer included something this person doesn't eat (${labels.join(", ")}). Try again. Leave out every ingredient that is, contains, or is made from these, and every dish built around them.`;
}

/** What the user sees when no safe recipe came back after a retry. */
export const NO_SAFE_MATCH =
  "I couldn't find a match that fits everything you don't eat. Try asking another way.";

type RecipeLike = { title?: unknown; ingredients?: Array<{ name?: unknown }>; instructions?: unknown };

/**
 * Runs an AI call, checks the recipes it returned, and if any break the user's
 * list asks once more with a note saying what went wrong. Recipes that still
 * break it are dropped. Every catch is logged, without who it was for: restrictions are health
 * information, so the log never ties them to a user.
 *
 * allRemoved: the AI returned recipes, but none were safe (show NO_SAFE_MATCH or similar).
 */
export async function generateSafe<T, R extends RecipeLike>(params: {
  filter: DietFilter;
  what: string;
  generate: (note?: string) => Promise<T>;
  recipesOf: (result: T) => R[];
  /** false: drop unsafe recipes without asking again (for calls too slow to repeat) */
  retry?: boolean;
}): Promise<{ result: T; recipes: R[]; allRemoved: boolean }> {
  const { filter, what, generate, recipesOf, retry = true } = params;
  const first = await generate();
  if (filter.empty) return { result: first, recipes: recipesOf(first), allRemoved: false };

  const broken = (rs: R[]) => [...new Set(rs.flatMap((r) => recipeViolations(filter, r)))];
  const firstBroken = broken(recipesOf(first));
  if (firstBroken.length === 0) return { result: first, recipes: recipesOf(first), allRemoved: false };

  if (!retry) {
    const all = recipesOf(first);
    const safe = all.filter((r) => recipeViolations(filter, r).length === 0);
    console.warn(`[diet-check] ${what}: removed ${all.length - safe.length} of ${all.length} (${firstBroken.join(", ")})`);
    return { result: first, recipes: safe, allRemoved: all.length > 0 && safe.length === 0 };
  }

  console.warn(`[diet-check] ${what} broke: ${firstBroken.join(", ")}; retrying`);
  const second = await generate(dietRetryNote(firstBroken));
  const all = recipesOf(second);
  const safe = all.filter((r) => recipeViolations(filter, r).length === 0);
  if (safe.length < all.length) {
    console.warn(
      `[diet-check] ${what}: removed ${all.length - safe.length} of ${all.length} after retry (${broken(all).join(", ")})`
    );
  }
  return { result: second, recipes: safe, allRemoved: all.length > 0 && safe.length === 0 };
}
