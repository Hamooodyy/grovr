/**
 * Matches recipe ingredients against the user's kitchen.
 * Shared by Home, the Recipes tab, and recipe detail so their counts always agree.
 * Mirrors the matching order in the backend's /api/pantry/deduct.
 */

import type { PantryItemResponse, RecipeIngredient } from "./api";
import { convertUnits, normalizeUnit } from "./units";

/** have = enough; unit_mismatch = have it but amounts can't be compared; not_enough = have some, but short */
export type IngredientStatus = "have" | "unit_mismatch" | "not_enough" | "missing";

const clean = (s: string) => s.toLowerCase().trim().replace(/\s+/g, " ");
const singular = (s: string) => (s.endsWith("s") ? s.slice(0, -1) : s);

/**
 * Partial match between a recipe ingredient and a kitchen item, on whole words: the shorter name
 * must be the ending of the longer one ("cheese" ↔ "cheddar cheese", "onion" ↔ "yellow onion").
 * So "butter" doesn't match "butter lettuce"; DISTINCT covers look-alikes such as "peanut butter".
 * A few base proteins also match from the start ("chicken" ↔ "chicken breast").
 * Mirrored in mobile/lib/ingredients.ts and app/api/pantry/deduct/route.ts: change both together.
 */
const START_MATCH = new Set(["chicken", "beef", "pork", "turkey", "lamb"]);

// Different products that only end like another one ("peanut butter" isn't butter). Add to this as testers find more.
const DISTINCT = new Set([
  "peanut butter", "almond butter", "cashew butter", "sunflower butter", "apple butter",
  "coconut milk", "almond milk", "oat milk", "soy milk", "rice milk", "cashew milk",
  "coconut cream", "sour cream", "ice cream", "cream cheese",
  "green onion", "sweet potato",
]);

function wordsMatch(a: string, b: string): boolean {
  const wa = a.split(" ").map(singular);
  const wb = b.split(" ").map(singular);
  const [short, long] = wa.length <= wb.length ? [wa, wb] : [wb, wa];
  if (short.length === 0 || short.length >= long.length) return false;
  if (DISTINCT.has(long.join(" "))) return false;
  if (long.slice(-short.length).join(" ") === short.join(" ")) return true;
  return short.length === 1 && START_MATCH.has(short[0]) && long[0] === short[0];
}

/** Case-insensitive match: exact name, then singular/plural, then whole-word partial. Expired items don't count. */
export function findPantryMatch(
  name: string,
  pantry: PantryItemResponse[]
): PantryItemResponse | undefined {
  const target = clean(name);
  const names = pantry
    .filter((p) => p.status !== "expired")
    .map((p) => ({ item: p, name: clean(p.canonicalName ?? p.name) }));
  return (
    names.find((p) => p.name === target)?.item ??
    names.find((p) => singular(p.name) === singular(target))?.item ??
    names.find((p) => wordsMatch(p.name, target))?.item
  );
}

export function getIngredientStatus(
  ing: RecipeIngredient,
  pantry: PantryItemResponse[]
): { status: IngredientStatus; match?: PantryItemResponse } {
  const match = findPantryMatch(ing.name, pantry);
  if (!match || match.quantity == null || match.quantity <= 0) return { status: "missing" };

  const needed = parseFloat(ing.quantity) || 0;
  if (needed <= 0) return { status: "have", match }; // recipe doesn't specify an amount
  // No unit means a count ("2 eggs"); mirrors the backend's /api/pantry/deduct
  const pantryUnit = normalizeUnit(match.unit || "ct");
  const recipeUnit = normalizeUnit(ing.unit || "ct");
  const neededInPantryUnit =
    pantryUnit === recipeUnit ? needed : convertUnits(needed, recipeUnit, pantryUnit);
  if (neededInPantryUnit == null) return { status: "unit_mismatch", match };

  return { status: match.quantity >= neededInPantryUnit ? "have" : "not_enough", match };
}

/** Card counts: "in your kitchen" = have + unit_mismatch; "need" = not_enough + missing. */
export function countKitchenMatches(
  ingredients: RecipeIngredient[],
  pantry: PantryItemResponse[]
): { inKitchen: number; need: number } {
  let inKitchen = 0;
  for (const ing of ingredients) {
    const { status } = getIngredientStatus(ing, pantry);
    if (status === "have" || status === "unit_mismatch") inKitchen++;
  }
  return { inKitchen, need: ingredients.length - inKitchen };
}

/**
 * Why a recipe is a good pick right now, from the kitchen items it uses that expire soon.
 * Items expiring today win: "Use your spinach before it expires today".
 * Otherwise: "Good way to use up your spinach", or "Uses up your spinach and milk" for two.
 * Null if it uses nothing that's expiring.
 */
export function expiringReason(
  ingredients: RecipeIngredient[],
  pantry: PantryItemResponse[]
): string | null {
  const matches = ingredients
    .map((i) => findPantryMatch(i.name, pantry))
    .filter((m): m is PantryItemResponse => !!m && (m.status === "urgent" || m.status === "use_soon"));
  const today = matches.filter((m) => m.status === "urgent");
  const pick = today.length > 0 ? today : matches;
  // Two names at most, so the line stays short; one kitchen item can match several ingredients
  const names = [...new Set(pick.map((m) => m.name.toLowerCase()))].slice(0, 2);
  if (names.length === 0) return null;
  const list = names.join(" and ");

  if (today.length > 0) {
    return `Use your ${list} before ${names.length > 1 ? "they expire" : "it expires"} today`;
  }
  return names.length > 1 ? `Uses up your ${list}` : `Good way to use up your ${list}`;
}
