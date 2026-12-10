import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { loadRecipeContext } from "@/lib/recipe-context";
import { mealTypeFor, parseMessages, runRecipeChat } from "@/lib/recipe-chat";
import { getQuota, release, reserve, resolveUserDate, clientIp, limitResponse } from "@/lib/daily-limit";
import { checkMessage, REFUSALS, type Flag } from "@/lib/moderation";
import { buildDietFilter, generateSafe, NO_SAFE_MATCH } from "@/lib/diet-check";

// Chat replies are kept small (no instructions) so they come back in seconds, not 20-35s
export const maxDuration = 60;

/**
 * GET /api/recipes/chat?localDate=YYYY-MM-DD
 * How many chat messages the user has left today: { limit, used, remaining }
 */
export async function GET(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;
  const localDate = new URL(request.url).searchParams.get("localDate");
  return NextResponse.json(await getQuota("chat", userId, await resolveUserDate(userId, localDate)));
}

/**
 * POST /api/recipes/chat
 * One turn of the recipe chat. The app keeps the conversation and sends it each time.
 * Body: { messages: ChatMessage[] (last one from the user), localHour?: number, localDate?: "YYYY-MM-DD" }
 * Returns: { reply: string, recipes: Recipe[] (no instructions), remaining: number | null }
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
  const messages = parseMessages(body.messages);
  if (!messages) {
    return NextResponse.json({ error: "Send a message to chat" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const date = await resolveUserDate(userId, body.localDate);
  const reservation = await reserve("chat", userId, date, clientIp(request));
  const refused = limitResponse("chat", reservation);
  if (refused) return refused;

  // A flagged message, or a flagged reply, gets a short refusal and doesn't use up a message
  const refuse = async (flag: Exclude<Flag, null>) => {
    await release("chat", userId, date, reservation);
    const { remaining } = await getQuota("chat", userId, date);
    return NextResponse.json({ reply: flag === "support" ? REFUSALS.support : REFUSALS.chat, recipes: [], remaining });
  };
  const inputFlag = await checkMessage(messages[messages.length - 1].content, "chat message", userId);
  if (inputFlag) return refuse(inputFlag);

  try {
    const ctx = await loadRecipeContext(profile);
    // Recipes with anything they don't eat get one retry, then are dropped
    const checked = await generateSafe({
      filter: await buildDietFilter(ctx),
      what: "chat recipes",
      clerkUserId: userId,
      generate: (note) => runRecipeChat({ ctx, messages, mealType: mealTypeFor(body.localHour), note }),
      recipesOf: (r) => r.recipes,
    });
    const recipes = checked.recipes;
    const reply = checked.allRemoved ? NO_SAFE_MATCH : checked.result.reply;
    const replyFlag = await checkMessage(reply, "chat reply", userId);
    if (replyFlag) return refuse(replyFlag);

    const { remaining } = await getQuota("chat", userId, date);
    return NextResponse.json({ reply, recipes, remaining });
  } catch (err) {
    await release("chat", userId, date, reservation);
    console.error("Recipe chat error:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again.", code: "chat_failed" },
      { status: 502 }
    );
  }
}
