import { NextResponse } from "next/server";
import { requireHousehold } from "@/lib/households";
import { db } from "@/lib/db";
import { recipeFeedback } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { readBody, recipeTitle } from "@/lib/validate";

const FeedbackBody = z.object({
  recipeTitle,
  feedback: z.enum(["like", "dislike", "neutral"]),
  reason: z.string().max(1000).nullish(),
  mode: z.enum(["toggle", "set"]).optional(),
});


/**
 * GET /api/recipes/feedback
 * Returns all recipe feedback for the user.
 */
export async function GET() {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;


  const feedback = await db
    .select()
    .from(recipeFeedback)
    .where(eq(recipeFeedback.householdId, householdId));

  return NextResponse.json({
    feedback: feedback.map((f) => ({
      id: f.id,
      recipeTitle: f.recipeTitle,
      feedback: f.feedback,
      reason: f.reason,
    })),
  });
}

/**
 * POST /api/recipes/feedback
 * Saves or updates feedback for a recipe.
 * Body: { recipeTitle: string, feedback: "like" | "dislike" | "neutral", reason?: string, mode?: "toggle" | "set" }
 * - toggle (default, used by thumbs): sending the same feedback again removes it
 * - set (used after cooking): always saves this feedback, never removes it
 * - neutral (a skipped post-cook rating) is only saved when there's no existing feedback,
 *   so it never overwrites a real like or dislike
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { profile, householdId } = ctx;


  const parsed = await readBody(request, FeedbackBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;
  const setMode = body.mode === "set";
  // Reasons only apply to dislikes; cap length since it goes into the LLM prompt
  const reason: string | null =
    body.feedback === "dislike" && body.reason?.trim()
      ? body.reason.trim().slice(0, 300)
      : null;

  // Check if feedback already exists for this recipe
  const existing = await db
    .select()
    .from(recipeFeedback)
    .where(
      and(
        eq(recipeFeedback.householdId, householdId),
        eq(recipeFeedback.recipeTitle, body.recipeTitle)
      )
    )
    .limit(1)
    .then((rows) => rows[0] ?? null);

  if (existing) {
    if (body.feedback === "neutral") {
      // Keep their real opinion
      return NextResponse.json({ unchanged: true, feedback: existing.feedback });
    }
    if (setMode && existing.feedback === body.feedback && !reason) {
      return NextResponse.json({ unchanged: true, feedback: existing.feedback });
    }
    if (existing.feedback === body.feedback && !reason) {
      // Same feedback — remove it (toggle off)
      await db.delete(recipeFeedback).where(eq(recipeFeedback.id, existing.id));
      return NextResponse.json({ removed: true });
    }
    // Different feedback — update
    await db
      .update(recipeFeedback)
      .set({ feedback: body.feedback, reason })
      .where(eq(recipeFeedback.id, existing.id));
    return NextResponse.json({ updated: true, feedback: body.feedback });
  }

  // New feedback
  await db.insert(recipeFeedback).values({
    userId: profile.id,
    householdId,
    recipeTitle: body.recipeTitle,
    feedback: body.feedback,
    reason,
  });

  return NextResponse.json({ created: true, feedback: body.feedback });
}
