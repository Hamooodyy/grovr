import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { loadRecipeContext } from "@/lib/recipe-context";
import { parseMessages } from "@/lib/recipe-chat";
import { runCookChat, type CookRecipe } from "@/lib/cook-chat";
import { release, reserve, resolveLocalDate } from "@/lib/daily-limit";

export const maxDuration = 60;

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Validates the recipe being cooked; returns null if it's unusable. */
function parseRecipe(raw: unknown): CookRecipe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, 120);
  const ingredients = Array.isArray(r.ingredients)
    ? r.ingredients
        .slice(0, 40)
        .map((i: Record<string, unknown>) => ({
          name: str(i?.name, 80),
          quantity: str(String(i?.quantity ?? ""), 10),
          unit: str(i?.unit, 10),
        }))
        .filter((i) => i.name)
    : [];
  const instructions = Array.isArray(r.instructions)
    ? r.instructions.filter((s): s is string => typeof s === "string").slice(0, 30).map((s) => s.slice(0, 600))
    : [];
  if (!title || ingredients.length === 0 || instructions.length === 0) return null;
  const servings = typeof r.servings === "number" && r.servings > 0 ? Math.min(r.servings, 50) : 2;
  return { title, servings, ingredients, instructions };
}

/**
 * POST /api/recipes/cook-chat
 * One question asked during Cook mode.
 * Body: { recipe: { title, servings, ingredients, instructions }, stepIndex: number,
 *         messages: ChatMessage[] (last one from the user), localDate?: "YYYY-MM-DD" }
 * Returns: { reply: string, swap: { from, replacements: [{ name, quantity, unit }] } | null }
 * Errors: 429 { code: "limit_reached" }, 502 { code: "chat_failed" }
 */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const recipe = parseRecipe(body.recipe);
  const messages = parseMessages(body.messages);
  if (!recipe || !messages) {
    return NextResponse.json({ error: "A recipe and a question are required" }, { status: 400 });
  }
  const stepIndex =
    typeof body.stepIndex === "number" ? Math.max(0, Math.min(recipe.instructions.length - 1, Math.floor(body.stepIndex))) : 0;

  const profile = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.clerkUserId, userId))
    .limit(1)
    .then((rows) => rows[0] ?? null);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const date = resolveLocalDate(body.localDate);
  const reservation = await reserve("cook", userId, date);
  if (reservation === "limit_reached") {
    return NextResponse.json(
      { error: "You've used today's cooking questions. Your recipe steps are all still here.", code: "limit_reached" },
      { status: 429 }
    );
  }

  try {
    const ctx = await loadRecipeContext(profile);
    const result = await runCookChat({ ctx, recipe, stepIndex, messages });
    return NextResponse.json(result);
  } catch (err) {
    await release("cook", userId, date, reservation);
    console.error("Cook chat error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again.", code: "chat_failed" },
      { status: 502 }
    );
  }
}
