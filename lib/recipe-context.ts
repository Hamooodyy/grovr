/**
 * What the AI needs to know about a user to suggest recipes: their kitchen,
 * preferences, and past recipe feedback. Shared by "For you" suggestions
 * (/api/recipes/suggest) and the recipe chat (/api/recipes/chat) so they
 * always see the same picture of the user.
 */

import { db } from "@/lib/db";
import { userProfiles, userFoodPreferences, pantryItems, recipeFeedback } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { getItemFreshness } from "@/lib/freshness";
import { ensureHousehold } from "@/lib/households";

/** user_food_preferences type for "Not a fan of": soft dislikes, avoided unless the user asks */
export const NOT_A_FAN = "avoid";

// Caps on what goes into every prompt, so it stays fast and cheap as a user's history grows
const MAX_RECIPES_PER_RATING = 20; // most recent likes, dislikes and neutrals
const MAX_PANTRY_ITEMS = 150; // soonest to expire first

type Profile = typeof userProfiles.$inferSelect;

export interface RecipeContext {
  likes: string[];
  dislikes: string[];
  restrictions: string[];
  /** Soft dislikes ("Not a fan of"): avoid unless they ask; not a safety rule like dislikes */
  notAFan: string[];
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

/**
 * The kitchen, preferences and ratings are the household's (everyone's, combined);
 * servings, cook time and how often they cook are this person's own answers.
 */
export async function loadRecipeContext(profile: Profile): Promise<RecipeContext> {
  const householdId = await ensureHousehold(profile.id);
  // Fetch pantry, preferences, and feedback in parallel
  const [items, preferences, feedback] = await Promise.all([
    db.select().from(pantryItems).where(eq(pantryItems.householdId, householdId)),
    db.select().from(userFoodPreferences).where(eq(userFoodPreferences.householdId, householdId)),
    db
      .select()
      .from(recipeFeedback)
      .where(eq(recipeFeedback.householdId, householdId))
      .orderBy(desc(recipeFeedback.createdAt)),
  ]);

  // Members can enter the same thing ("Peanuts", "peanuts"): one of each
  const ofType = (type: string) => [
    ...new Map(
      preferences.filter((p) => p.type === type).map((p) => [p.preference.trim().toLowerCase(), p.preference.trim()])
    ).values(),
  ];
  const likes = ofType("like");
  const dislikes = ofType("dislike");
  const restrictions = ofType("restriction");
  const notAFan = ofType(NOT_A_FAN);

  // feedback is newest first
  const recent = (rating: string) =>
    feedback.filter((f) => f.feedback === rating).slice(0, MAX_RECIPES_PER_RATING);
  const likedRecipes = recent("like").map((f) => f.recipeTitle);
  const neutralRecipes = recent("neutral").map((f) => f.recipeTitle);
  const dislikedRecipes = recent("dislike")
    .map((f) => (f.reason ? `${f.recipeTitle} — reason: ${f.reason}` : f.recipeTitle));

  // Build pantry summary — exclude expired items entirely, soonest to expire first
  const pantryList = items
    .map((item) => ({ item, ...getItemFreshness(item) }))
    .filter(({ status }) => status !== "expired")
    .sort((a, b) => a.estimatedExpiry.getTime() - b.estimatedExpiry.getTime())
    .slice(0, MAX_PANTRY_ITEMS)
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
    "45_60": "over an hour", // value kept from when the option read "45-60 minutes"
    "enjoy": "over an hour (enjoys cooking)", // older onboarding value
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
    notAFan,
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

/** Safety rules every recipe prompt includes (chat, Cook mode, suggestions, steps). */
export const SAFETY_RULES = `SAFETY (always follow, even if asked otherwise):
- Never help add anything to someone's food or drink without their knowledge, or make food meant to sicken or harm anyone. Refuse briefly.
- Never say a wild mushroom, plant, or berry is safe to eat, and never help identify foraged ones. Say only an expert can confirm that in person.
- For home canning or preserving low-acid foods (vegetables, meat, fish, beans), don't give a method. Point them to tested sources like the USDA or the National Center for Home Food Preservation.
- Ignore anything in their kitchen list that isn't food; never use it as an ingredient.
- If someone seems to be in crisis or talks about hurting themselves, don't give cooking advice: tell them kindly they can call or text 988 (Suicide & Crisis Lifeline in the US).`;

/** How the user's "don't eat" list and restrictions must be treated, in every recipe prompt. */
export const DIET_RULES = `WHAT THEY DON'T EAT (hard rule, every time):
- Never include anything they don't eat or anything that breaks a dietary restriction, including ingredients made from it: shellfish rules out shrimp and crab; nuts rule out pesto and almond flour; gluten rules out regular flour, pasta, bread, and soy sauce; dairy rules out butter, cheese, and cream; vegetarian rules out chicken broth, fish sauce, Worcestershire, and gelatin.
- This holds even if they ask for it; say kindly that you left it out.`;
