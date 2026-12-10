import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { loadRecipeContext } from "@/lib/recipe-context";
import { parseMessages } from "@/lib/recipe-chat";
import { runCookChat, type CookRecipe } from "@/lib/cook-chat";
import { release, reserve, resolveUserDate, clientIp, limitResponse } from "@/lib/daily-limit";
import { checkMessage, REFUSALS, type Flag } from "@/lib/moderation";
import { buildDietFilter, generateSafe } from "@/lib/diet-check";

const NO_SAFE_SWAP =
  "I couldn't find a swap that fits everything you don't eat. You could try leaving it out.";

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
 * Errors: 429 { code: "limit_reached" | "too_fast" }, 502 { code: "chat_failed" }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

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

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const date = await resolveUserDate(userId, body.localDate);
  const reservation = await reserve("cook", userId, date, clientIp(request));
  const refused = limitResponse("cook", reservation);
  if (refused) return refused;

  // A flagged question, or a flagged reply, gets a short refusal and doesn't use up a question
  const refuse = async (flag: Exclude<Flag, null>) => {
    await release("cook", userId, date, reservation);
    return NextResponse.json({ reply: flag === "support" ? REFUSALS.support : REFUSALS.cook, swap: null });
  };
  const inputFlag = await checkMessage(messages[messages.length - 1].content, "cook question", userId);
  if (inputFlag) return refuse(inputFlag);

  try {
    const ctx = await loadRecipeContext(profile);
    // A swap with anything they don't eat gets one retry, then is dropped
    const checked = await generateSafe({
      filter: await buildDietFilter(ctx),
      what: "cook swap",
      clerkUserId: userId,
      generate: (note) => runCookChat({ ctx, recipe, stepIndex, messages, note }),
      recipesOf: (r) => (r.swap ? [{ ingredients: r.swap.replacements }] : []),
    });
    const result = checked.allRemoved
      ? { reply: NO_SAFE_SWAP, swap: null }
      : checked.result;
    const replyFlag = await checkMessage(result.reply, "cook reply", userId);
    if (replyFlag) return refuse(replyFlag);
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
