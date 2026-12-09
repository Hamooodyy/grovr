import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { loadRecipeContext } from "@/lib/recipe-context";
import { mealTypeFor, parseMessages, runRecipeChat } from "@/lib/recipe-chat";
import { getQuota, release, reserve, resolveLocalDate } from "@/lib/daily-limit";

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
  return NextResponse.json(await getQuota("chat", userId, resolveLocalDate(localDate)));
}

/**
 * POST /api/recipes/chat
 * One turn of the recipe chat. The app keeps the conversation and sends it each time.
 * Body: { messages: ChatMessage[] (last one from the user), localHour?: number, localDate?: "YYYY-MM-DD" }
 * Returns: { reply: string, recipes: Recipe[] (no instructions), remaining: number | null }
 * Errors: 429 { code: "limit_reached" }, 502 { code: "chat_failed" }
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

  const date = resolveLocalDate(body.localDate);
  const reservation = await reserve("chat", userId, date);
  if (reservation === "limit_reached") {
    return NextResponse.json(
      { error: "You've used today's recipe chat messages. You can chat again tomorrow.", code: "limit_reached" },
      { status: 429 }
    );
  }

  try {
    const ctx = await loadRecipeContext(profile);
    const { reply, recipes } = await runRecipeChat({
      ctx,
      messages,
      mealType: mealTypeFor(body.localHour),
    });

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
