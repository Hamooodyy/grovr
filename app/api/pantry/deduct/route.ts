import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { normalizeUnit, convertUnits, sameFamily } from "@/lib/units";
import { z } from "zod";
import { readBody, recipeIngredient } from "@/lib/validate";

const DeductBody = z.object({ ingredients: z.array(recipeIngredient).max(60) });

// Staples that don't get deducted — you don't "run out" of these from one recipe
const STAPLES = new Set([
  "salt", "black pepper", "pepper", "olive oil", "vegetable oil",
  "cooking spray", "water", "garlic powder", "onion powder",
  "cumin", "paprika", "oregano", "basil", "cinnamon", "chili powder",
  "red pepper flakes", "italian seasoning", "thyme", "rosemary",
  "bay leaves", "turmeric", "cayenne pepper", "curry powder",
  "nutmeg", "sugar", "flour", "baking soda", "baking powder",
  "vinegar", "soy sauce", "hot sauce",
]);

type PantryRow = typeof pantryItems.$inferSelect;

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

/** Finds the kitchen item for a recipe ingredient (case-insensitive): exact, then singular/plural, then whole-word partial. */
function findMatch(ingredientName: string, items: PantryRow[]): PantryRow | undefined {
  const target = clean(ingredientName);
  const names = items.map((item) => ({ item, name: clean(item.canonicalName) }));
  return (
    names.find((n) => n.name === target)?.item ??
    names.find((n) => singular(n.name) === singular(target))?.item ??
    names.find((n) => wordsMatch(n.name, target))?.item
  );
}

/**
 * POST /api/pantry/deduct
 * Subtracts recipe ingredients from the user's pantry.
 * Matches against the current kitchen, not the recipe's inPantry flag (which is an LLM guess
 * frozen at generation/save time).
 * Body: { ingredients: Array<{ name, quantity, unit }> }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const parsed = await readBody(request, DeductBody);
  if ("response" in parsed) return parsed.response;
  const ingredients = parsed.data.ingredients.map((i) => ({
    name: i.name,
    quantity: i.quantity ?? "",
    unit: i.unit ?? "",
  }));

  // Staples aren't deducted
  const toDeduct = ingredients.filter(
    (ing) => !STAPLES.has(clean(ing.name))
  );

  const userItems = await db
    .select()
    .from(pantryItems)
    .where(eq(pantryItems.userId, profile.id));

  const deducted: string[] = [];
  const removed: string[] = [];
  const skipped: Array<{ name: string; pantryUnit: string | null; recipeUnit: string }> = [];

  for (const ing of toDeduct) {
    const match = findMatch(ing.name, userItems);
    if (!match) continue;

    // Null quantity means 0 — remove the item
    if (match.quantity == null || match.quantity <= 0) {
      await db
        .delete(pantryItems)
        .where(and(eq(pantryItems.id, match.id), eq(pantryItems.userId, profile.id)));
      removed.push(match.name);
      continue;
    }

    const recipeQty = parseFloat(ing.quantity) || 0;
    if (recipeQty <= 0) {
      skipped.push({ name: match.name, pantryUnit: match.unit, recipeUnit: ing.unit });
      continue;
    }

    // No unit means a count ("2 eggs"), matching the app's ingredient check
    const pantryUnit = normalizeUnit(match.unit || "ct");
    const recipeUnit = normalizeUnit(ing.unit || "ct");

    if (pantryUnit === recipeUnit) {
      // Exact unit match — subtract directly
      const remaining = match.quantity - recipeQty;
      if (remaining <= 0) {
        await db
          .delete(pantryItems)
          .where(and(eq(pantryItems.id, match.id), eq(pantryItems.userId, profile.id)));
        removed.push(match.name);
      } else {
        await db
          .update(pantryItems)
          .set({ quantity: Math.round(remaining * 100) / 100 })
          .where(and(eq(pantryItems.id, match.id), eq(pantryItems.userId, profile.id)));
        deducted.push(match.name);
      }
    } else if (sameFamily(pantryUnit, recipeUnit)) {
      // Same family (e.g., lbs vs g, dozen vs ct) — convert recipe qty to pantry unit
      const convertedRecipeQty = convertUnits(recipeQty, recipeUnit, pantryUnit);
      if (convertedRecipeQty == null) {
        skipped.push({ name: match.name, pantryUnit: match.unit, recipeUnit: ing.unit });
        continue;
      }
      const remaining = match.quantity - convertedRecipeQty;
      if (remaining <= 0) {
        await db
          .delete(pantryItems)
          .where(and(eq(pantryItems.id, match.id), eq(pantryItems.userId, profile.id)));
        removed.push(match.name);
      } else {
        await db
          .update(pantryItems)
          .set({ quantity: Math.round(remaining * 100) / 100 })
          .where(and(eq(pantryItems.id, match.id), eq(pantryItems.userId, profile.id)));
        deducted.push(match.name);
      }
    } else {
      // Incompatible unit families — skip
      skipped.push({ name: match.name, pantryUnit: match.unit, recipeUnit: ing.unit });
    }
  }

  return NextResponse.json({ deducted, removed, skipped });
}
