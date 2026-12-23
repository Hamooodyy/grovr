import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { cacheEnd, getOpenAI, logCacheUse, PROMPT_CACHE_KEYS, RECIPE_MODEL } from "@/lib/openai";
import { DIET_RULES, INGREDIENT_FORMAT_RULES, loadRecipeContext, SAFETY_RULES } from "@/lib/recipe-context";
import { clientIp, limitResponse, release, reserve, resolveUserDate } from "@/lib/daily-limit";
import { buildDietFilter, generateSafe } from "@/lib/diet-check";
import { z } from "zod";
import { itemName, localDate as localDateField, recipeTitle } from "@/lib/validate";

// Titles to skip and the must-use ingredient go into the prompt, so they're capped
const SuggestBody = z.object({
  count: z.number().int().min(1).max(6).optional(),
  exclude: z.array(recipeTitle).max(60).optional(),
  localDate: localDateField.optional(),
  ingredient: itemName.optional(),
  localHour: z.number().int().min(0).max(23).optional(),
});

// gpt-6-luna takes ~20-35s for a 4-recipe batch, so allow up to 60s on Vercel
export const maxDuration = 60;

/**
 * The fixed part of the suggestions prompt, the same for every user. At ~920 tokens it's under
 * OpenAI's 1,024-token caching minimum on its own, so the cache point sits after the user's
 * kitchen and profile instead: a user's repeat requests (refresh, Home then Cook tab) reuse both.
 */
const SUGGEST_RULES = `You are a home cooking assistant. Suggest real-world home recipes the user would actually want to cook.
Their kitchen inventory and profile come next, then what they're asking for right now.

RULES:
- Suggest recipes that match their favorite cuisines and cooking style
- Recipes MUST respect their cook time preference — if they like quick meals, don't suggest a 2-hour braise
- NEVER include foods they never eat, or anything that breaks their dietary restrictions
- NEVER use expired ingredients. If ingredients are marked [USE TODAY] or [use soon], try to use them in at least 1-2 recipes to reduce waste
- Mark each ingredient as inPantry: true if it matches something in their kitchen inventory, false if they need to buy it
- Include a good variety — different cuisines, proteins, and cooking styles
- Keep it practical — home cooking, not restaurant-level
- Be creative — put a fresh spin on familiar dishes. Vary flavor profiles, spice levels, and techniques so each batch feels different from the last
- Don't write cooking steps; the app writes detailed steps when a recipe is opened or cooked

${INGREDIENT_FORMAT_RULES}

${DIET_RULES}

${SAFETY_RULES}

Return ONLY valid JSON matching this schema:
{
  "recipes": [
    {
      "title": "string",
      "description": "string (1 sentence)",
      "cookTime": "string (e.g. '25 min')",
      "difficulty": "Easy" | "Medium" | "Hard",
      "servings": number,
      "ingredients": [
        { "name": "string", "quantity": "string", "unit": "string", "inPantry": boolean }
      ]
    }
  ]
}`;

/**
 * POST /api/recipes/suggest
 * Uses GPT-6 Luna to suggest recipes based on pantry items and user preferences.
 * Body (all optional): { count, exclude, ingredient, localHour, localDate: "YYYY-MM-DD" }
 * Errors: 429 { code: "limit_reached" | "too_fast" }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  // Optional params: count (default 4), exclude (titles to skip), ingredient (must-use), localHour (0-23)
  let recipeCount = 4;
  let excludeTitles: string[] = [];
  let mustUseIngredient: string | null = null;
  let mealType: "breakfast" | "lunch" | "dinner" = "dinner";
  let localDate: unknown;
  // No body at all means the defaults; a body with the wrong shape is a 400
  const text = await request.text();
  if (text.trim()) {
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const parsed = SuggestBody.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    const body = parsed.data;
    if (body.count) recipeCount = body.count;
    excludeTitles = body.exclude ?? [];
    localDate = body.localDate;
    if (body.ingredient) mustUseIngredient = body.ingredient;
    if (body.localHour !== undefined) {
      const h = body.localHour;
      mealType = h < 11 ? "breakfast" : h < 15 ? "lunch" : "dinner";
    }
  }

  const profile = await getProfile(userId);

  if (!profile) return profileNotFound().response;

  const {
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
  } = await loadRecipeContext(profile);

  // Their kitchen and profile: the same across a user's requests until their kitchen changes, so it's cached
  const userProfile = `KITCHEN INVENTORY (what they already have):
${pantryList.length > 0 ? pantryList.join("\n") : "(empty — nothing usable in their kitchen right now)"}

USER PROFILE:
- Serves: ${servings} people
- Cooks: ${frequency}
- Preferred cook time: ${cookTimes || "no preference"}
${likes.length > 0 ? `- Favorite cuisines: ${likes.join(", ")}` : ""}
${dislikes.length > 0 ? `- Foods they never eat, e.g. allergies (never include these): ${dislikes.join(", ")}` : ""}
${restrictions.length > 0 ? `- Dietary restrictions: ${restrictions.join(", ")}` : ""}
${notAFan.length > 0 ? `- Not a fan of (leave these out): ${notAFan.join(", ")}` : ""}
${likedRecipes.length > 0 ? `\nPAST RECIPES THEY LIKED (suggest similar styles):\n${likedRecipes.map((r) => `- ${r}`).join("\n")}` : ""}
${dislikedRecipes.length > 0 ? `\nPAST RECIPES THEY DISLIKED (avoid similar styles; when a reason is given, avoid that specific issue, not the whole cuisine or dish type):\n${dislikedRecipes.map((r) => `- ${r}`).join("\n")}` : ""}
${neutralRecipes.length > 0 ? `\nRECIPES THEY COOKED WITHOUT A STRONG OPINION (neutral: don't lean toward or away from these styles because of them):\n${neutralRecipes.map((r) => `- ${r}`).join("\n")}` : ""}`;

  // What's different on each request: meal, how many, what to include or skip
  const userRequest = `Suggest ${recipeCount} delicious, real-world ${mealType} recipes that this user would actually want to cook.
The user is looking for ${mealType} ideas right now. All recipes should be appropriate for ${mealType}.
${mustUseIngredient ? `\nIMPORTANT: Every recipe MUST use "${mustUseIngredient}" as a key ingredient. The user specifically wants to cook with this.\n` : ""}${excludeTitles.length > 0 ? `\nDO NOT suggest any of these recipes (already shown):\n${excludeTitles.map((t) => `- ${t}`).join("\n")}\n` : ""}

RECIPE MIX (critical):
${pantryList.length === 0 ? `- The kitchen is empty, so ALL ${recipeCount} recipes are DISCOVERY recipes based on their cuisine preferences and cooking style. Mark every ingredient inPantry: false
` : `- Recipes 1-${Math.floor(recipeCount / 2)}: PANTRY recipes. Build these around what's in the kitchen inventory above. Use as many existing ingredients as possible, and only add a few extras
- Recipes ${Math.floor(recipeCount / 2) + 1}-${recipeCount}: DISCOVERY recipes. These must IGNORE the kitchen inventory entirely. Suggest completely new dishes with ingredients the user does NOT already have. Think of these as "what if you tried something totally different." Do not force-include pantry items in these — treat them as if the kitchen is empty and recommend based only on their cuisine preferences and cooking style
`}- Vary proteins, cuisines, and cooking styles across all ${recipeCount} recipes
`;

  const date = await resolveUserDate(userId, localDate);
  const reservation = await reserve("suggest", userId, date, clientIp(request));
  const refused = limitResponse("suggest", reservation);
  if (refused) return refused;

  try {
    // Recipes with anything they don't eat are dropped. No retry: a batch takes 20-35s,
    // and a second one could run past Vercel's 60s limit
    const checked = await generateSafe({
      filter: await buildDietFilter({ dislikes, restrictions }),
      what: "suggestions",
      retry: false,
      generate: async () => {
        const completion = await getOpenAI().chat.completions.create({
          model: RECIPE_MODEL,
          messages: [
            { role: "system", content: SUGGEST_RULES },
            { role: "user", content: cacheEnd(userProfile) },
            { role: "user", content: userRequest },
          ],
          response_format: { type: "json_object" },
          temperature: 1.0,
          // Fastest thinking level Luna supports; the token budget includes its hidden reasoning
          reasoning_effort: "low",
          max_completion_tokens: recipeCount === 1 ? 2000 : 6000,
          prompt_cache_key: PROMPT_CACHE_KEYS.suggest,
        });
        logCacheUse("suggest", completion.usage);
        const content = completion.choices[0]?.message?.content;
        if (!content) throw new Error("No response from AI");
        return JSON.parse(content) as { recipes?: Array<{ ingredients?: Array<{ name?: unknown }>; instructions?: unknown }> };
      },
      recipesOf: (r) => (Array.isArray(r.recipes) ? r.recipes : []),
    });
    // Steps come later from /api/recipes/details (the recipe page and Cook mode fetch them)
    const recipes = checked.recipes.map((r) => ({ ...r, instructions: [] }));
    return NextResponse.json({ ...checked.result, recipes });
  } catch (err) {
    await release("suggest", userId, date, reservation);
    console.error("Recipe suggestion error:", err);
    return NextResponse.json(
      { error: "Failed to generate recipes" },
      { status: 500 }
    );
  }
}
