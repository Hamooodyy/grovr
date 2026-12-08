import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import OpenAI from "openai";

/**
 * Step-by-step instructions for a recipe from the recipe chat.
 * Chat replies leave instructions out so they arrive quickly; the app asks
 * for them here when a recipe is opened.
 */

export const maxDuration = 60;

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  timeout: 55000,
  maxRetries: 0,
});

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
 * Body: { recipe: { title, description?, cookTime?, servings?, ingredients: [{ name, quantity, unit }] } }
 * Returns: { instructions: string[] }
 */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let recipe: Record<string, unknown>;
  try {
    const body = await request.json();
    recipe = body.recipe ?? {};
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

  const prompt = `Write clear, step-by-step cooking instructions for this home recipe.

RECIPE: ${title}
${str(recipe.description, 300)}
Cook time: ${str(recipe.cookTime, 30) || "not specified"} · Serves ${typeof recipe.servings === "number" ? recipe.servings : 2}

INGREDIENTS:
${ingredients.join("\n")}

RULES:
- 4 to 10 steps, each one or two sentences, in the order you'd actually do them.
- Use only the ingredients listed, plus basics like salt, pepper, oil, and water.
- Include times and heat levels where they matter (e.g. "over medium heat for 5 minutes").
- Fit the stated cook time.
- Plain text, no numbering (the app numbers the steps).`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-6-luna",
      messages: [{ role: "user", content: prompt }],
      response_format: {
        type: "json_schema",
        json_schema: { name: "recipe_steps", strict: true, schema: RESPONSE_SCHEMA },
      },
      reasoning_effort: "low",
      max_completion_tokens: 2500,
    });
    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error("No response from AI");
    const parsed = JSON.parse(content) as { instructions?: unknown };
    const instructions = Array.isArray(parsed.instructions)
      ? parsed.instructions.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      : [];
    if (instructions.length === 0) throw new Error("No instructions returned");
    return NextResponse.json({ instructions });
  } catch (err) {
    console.error("Recipe details error:", err);
    return NextResponse.json({ error: "Couldn't load the steps. Please try again." }, { status: 502 });
  }
}
