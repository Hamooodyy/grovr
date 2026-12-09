/**
 * What the AI needs to know about a user to suggest recipes: their kitchen,
 * preferences, and past recipe feedback. Shared by "For you" suggestions
 * (/api/recipes/suggest) and the recipe chat (/api/recipes/chat) so they
 * always see the same picture of the user.
 */

import { db } from "@/lib/db";
import { userProfiles, userFoodPreferences, pantryItems, recipeFeedback } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { getItemFreshness } from "@/lib/freshness";

type Profile = typeof userProfiles.$inferSelect;

export interface RecipeContext {
  likes: string[];
  dislikes: string[];
  restrictions: string[];
  likedRecipes: string[];
  dislikedRecipes: string[];
  /** Cooked with a skipped rating: no strong opinion either way */
  neutralRecipes: string[];
  /** Non-expired kitchen items, one per line, e.g. "- spinach (1 bunch) [use soon]" */
  pantryList: string[];
  servings: string;
  cookTimes: string;
  frequency: string;
}

export async function loadRecipeContext(profile: Profile): Promise<RecipeContext> {
  // Fetch pantry, preferences, and feedback in parallel
  const [items, preferences, feedback] = await Promise.all([
    db.select().from(pantryItems).where(eq(pantryItems.userId, profile.id)),
    db.select().from(userFoodPreferences).where(eq(userFoodPreferences.userId, profile.id)),
    db.select().from(recipeFeedback).where(eq(recipeFeedback.userId, profile.id)),
  ]);

  const likes = preferences.filter((p) => p.type === "like").map((p) => p.preference);
  const dislikes = preferences.filter((p) => p.type === "dislike").map((p) => p.preference);
  const restrictions = preferences.filter((p) => p.type === "restriction").map((p) => p.preference);

  const likedRecipes = feedback.filter((f) => f.feedback === "like").map((f) => f.recipeTitle);
  const neutralRecipes = feedback.filter((f) => f.feedback === "neutral").map((f) => f.recipeTitle);
  const dislikedRecipes = feedback
    .filter((f) => f.feedback === "dislike")
    .map((f) => (f.reason ? `${f.recipeTitle} — reason: ${f.reason}` : f.recipeTitle));

  // Build pantry summary — exclude expired items entirely
  const pantryList = items
    .map((item) => ({ item, status: getItemFreshness(item).status }))
    .filter(({ status }) => status !== "expired")
    .map(({ item, status }) => {
      const qty = item.quantity && item.unit ? `${item.quantity} ${item.unit}` : "";
      const urgency =
        status === "urgent" ? " [USE TODAY]" :
        status === "use_soon" ? " [use soon]" : "";
      return `- ${item.name}${qty ? ` (${qty})` : ""}${urgency}`;
    });

  const servings = profile.servingSize === "5_plus" ? "5+"
    : profile.servingSize === "3_4" ? "3-4"
    : profile.servingSize ?? "2";

  const cookTimeMap: Record<string, string> = {
    "15_20": "quick meals under 20 minutes",
    "30": "about 30 minutes",
    "enjoy": "45-60 minutes (enjoys cooking)",
    "depends": "flexible",
  };
  const cookTimes = (profile.cookingTimes ?? [])
    .map((t) => cookTimeMap[t] ?? t)
    .join(", ");

  const frequencyMap: Record<string, string> = {
    daily: "every day",
    few_times: "a few times a week",
    once_twice: "once or twice a week",
    not_often: "not very often",
  };
  const frequency = frequencyMap[profile.cookingFrequency ?? ""] ?? "a few times a week";

  return {
    likes,
    dislikes,
    restrictions,
    likedRecipes,
    dislikedRecipes,
    neutralRecipes,
    pantryList,
    servings,
    cookTimes,
    frequency,
  };
}

/** How ingredients must be written, so they match kitchen items and shopping lists. */
export const INGREDIENT_FORMAT_RULES = `INGREDIENT FORMATTING (critical):
- "name" must be a plain grocery item name — exactly what you'd see on a shelf or shopping list
  GOOD: "red bell pepper", "chicken breast", "cheddar cheese", "yellow onion"
  BAD: "assorted bell peppers, sliced", "boneless skinless chicken breast, cubed", "freshly grated parmesan"
- NO prep instructions in the name (no "diced", "sliced", "minced", "chopped", "grated", "cubed", etc.)
- NO descriptive modifiers like "fresh", "assorted", "quality", "good". Only include modifiers that distinguish the product (e.g. "red bell pepper" vs "green bell pepper")
- If a recipe needs multiple colors/types, list each as a separate ingredient with its own quantity (e.g. 1 red bell pepper + 1 green bell pepper, NOT "2 assorted bell peppers")
- "quantity" must be a number as a string (e.g. "1", "0.5", "2")
- "unit" must be one of: ct, oz, lbs, g, tsp, tbsp, cup, fl oz, pint, quart, gallon, mL, L, clove, slice, can, stick, head, sprig, dozen, bunch
- Prep details (slicing, dicing, marinating) belong in the instructions, NOT in the ingredient name`;
