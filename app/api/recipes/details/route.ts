import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { getProfile, requireUser } from "@/lib/auth";
import { getOpenAI, RECIPE_MODEL } from "@/lib/openai";
import { buildStepsPrompt } from "@/lib/recipe-steps";
import { buildDietFilter, generateSafe, loadDietLists } from "@/lib/diet-check";
import { clientIp, limitResponse, release, reserve, resolveUserDate } from "@/lib/daily-limit";
import { kvGet, kvSet, STEPS_PREFIX } from "@/lib/kv";

/**
 * Step-by-step instructions for a recipe from the recipe chat.
 * Chat replies leave instructions out so they arrive quickly; the app asks
 * for them here when a recipe is opened.
 */

export const maxDuration = 60;

/** How long finished steps are kept. A recipe's steps don't go stale; this just bounds storage. */
const STEPS_TTL_SECONDS = 30 * 24 * 60 * 60;

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    instructions: { type: "array", items: { type: "string" } },
  },
  required: ["instructions"],
  additionalProperties: false,
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/**
 * POST /api/recipes/details
 * Body: { recipe: { title, description?, cookTime?, servings?, ingredients: [{ name, quantity, unit }] },
 *         localDate?: "YYYY-MM-DD" }
 * Returns: { instructions: string[] }
 * Errors: 429 { code: "limit_reached" | "too_fast" }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  let recipe: Record<string, unknown>;
  let localDate: unknown;
  try {
    const body = await request.json();
    recipe = body.recipe ?? {};
    localDate = body.localDate;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const title = str(recipe.title, 120);
  const ingredients = Array.isArray(recipe.ingredients)
    ? recipe.ingredients
        .slice(0, 30)
        .map((i: Record<string, unknown>) =>
          `- ${str(i?.quantity, 10)} ${str(i?.unit, 10)} ${str(i?.name, 80)}`.replace(/\s+/g, " ").trim()
        )
        .filter((line: string) => line.length > 2)
    : [];
  if (!title || ingredients.length === 0) {
    return NextResponse.json({ error: "A recipe with ingredients is required" }, { status: 400 });
  }

  // What they don't eat, so the steps never add it (e.g. "top with peanuts")
  const profile = await getProfile(userId);
  const diet = profile ? await loadDietLists(profile.id) : { dislikes: [], restrictions: [] };
  const avoid = [...diet.dislikes, ...diet.restrictions];

  const prompt = buildStepsPrompt(
    {
      title,
      description: str(recipe.description, 300),
      cookTime: str(recipe.cookTime, 30),
      servings: typeof recipe.servings === "number" ? recipe.servings : 2,
      ingredients,
    },
    avoid
  );

  // Same recipe and same "don't eat" list as an earlier request → same prompt → reuse those steps.
  // Instant, and doesn't count toward the daily limit. Any prompt change (rules included) misses the cache.
  const cacheKey = `${STEPS_PREFIX}${createHash("sha256").update(prompt).digest("hex")}`;
  const saved = await kvGet<string[]>(cacheKey);
  if (Array.isArray(saved) && saved.length > 0) {
    return NextResponse.json({ instructions: saved });
  }

  const date = await resolveUserDate(userId, localDate);
  const reservation = await reserve("details", userId, date, clientIp(request));
  const refused = limitResponse("details", reservation);
  if (refused) return refused;

  const writeSteps = async (note?: string): Promise<string[]> => {
    const completion = await getOpenAI().chat.completions.create({
      model: RECIPE_MODEL,
      messages: [
        { role: "user", content: prompt },
        ...(note ? [{ role: "system" as const, content: note }] : []),
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "recipe_steps", strict: true, schema: RESPONSE_SCHEMA },
      },
      reasoning_effort: "low",
      // Detailed steps run longer; the budget also covers hidden reasoning
      max_completion_tokens: 5000,
    });
    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error("No response from AI");
    const parsed = JSON.parse(content) as { instructions?: unknown };
    const steps = Array.isArray(parsed.instructions)
      ? parsed.instructions.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    if (steps.length === 0) throw new Error("No instructions returned");
    return steps;
  };

  try {
    // Steps that add anything they don't eat get one retry, then fail
    const checked = await generateSafe({
      filter: await buildDietFilter(diet),
      what: "recipe steps",
      generate: writeSteps,
      recipesOf: (steps) => [{ instructions: steps }],
    });
    if (checked.allRemoved) throw new Error("Steps kept adding something the user doesn't eat");
    await kvSet(cacheKey, checked.result, STEPS_TTL_SECONDS);
    return NextResponse.json({ instructions: checked.result });
  } catch (err) {
    await release("details", userId, date, reservation);
    console.error("Recipe details error:", err);
    return NextResponse.json({ error: "Couldn't load the steps. Please try again." }, { status: 502 });
  }
}
