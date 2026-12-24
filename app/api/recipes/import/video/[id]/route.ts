import { after, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { recipeImports } from "@/lib/db/schema";
import { requireHousehold } from "@/lib/households";
import { removeJob, runVideoJob } from "@/lib/recipe-video-jobs";

// The read runs after the response, inside this function's time: download, ffmpeg, transcript,
// recipe. ~10-30s for most videos; raise to 300 if Vercel's plan allows, for long ones.
export const maxDuration = 60;

function importId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * POST /api/recipes/import/video/{id}
 * The phone finished uploading: start reading. Returns at once ({ status: "reading" });
 * the Cookbook card polls GET /api/recipes/import/video until it's ready or failed.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const id = importId((await params).id);
  if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const [row] = await db
    .update(recipeImports)
    .set({ status: "reading", updatedAt: new Date() })
    .where(and(eq(recipeImports.id, id), eq(recipeImports.householdId, ctx.householdId), eq(recipeImports.status, "uploading")))
    .returning();
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });

  after(() => runVideoJob(id));
  return NextResponse.json({ status: "reading" });
}

/**
 * DELETE /api/recipes/import/video/{id}
 * The recipe was saved or discarded, or they've seen the failure: the card goes.
 * Discarding doesn't give the import back.
 */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const id = importId((await params).id);
  if (!id) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await removeJob(ctx.householdId, id);
  return NextResponse.json({ ok: true });
}
