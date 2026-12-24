/**
 * The background side of video imports: one recipe_imports row per video, read after the
 * phone finishes uploading. The row carries what's needed to give the import back if
 * reading fails (the user's Clerk id, the day it was counted on, how it was counted).
 */

import { and, desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { recipeImports } from "@/lib/db/schema";
import { release, type Reservation } from "@/lib/daily-limit";
import { dietWarnings, writeRecipe, type DietWarning, type ImportedRecipe } from "@/lib/recipe-import";
import { deleteVideo, readVideo } from "@/lib/recipe-video";

/** A read that's been going this long died with its function: show it as failed */
export const STALE_MINUTES = 10;

export interface JobMeta {
  clerkUserId: string;
  date: string;
  reservation: Reservation;
}

export interface ReadyResult {
  recipe: ImportedRecipe;
  warnings: DietWarning[];
  recipeCount: number;
}

/** What the app sees: uploading and reading look the same to it */
export type JobView =
  | { id: number; status: "reading" }
  | ({ id: number; status: "ready" } & ReadyResult & { credit: null })
  | { id: number; status: "failed"; error: "not_recipe" | "too_long" | "failed" };

type Row = typeof recipeImports.$inferSelect;

export function jobView(row: Row): JobView {
  if (row.status === "ready" && row.result) {
    return { id: row.id, status: "ready", credit: null, ...(row.result as ReadyResult) };
  }
  if (row.status === "failed") {
    const error = row.error === "not_recipe" || row.error === "too_long" ? row.error : "failed";
    return { id: row.id, status: "failed", error };
  }
  return { id: row.id, status: "reading" };
}

/** The household's import, if any: running, waiting to be checked, or just failed. Stale reads become failed. */
export async function currentJob(householdId: number): Promise<Row | null> {
  const [row] = await db
    .select()
    .from(recipeImports)
    .where(eq(recipeImports.householdId, householdId))
    .orderBy(desc(recipeImports.createdAt))
    .limit(1);
  if (!row) return null;
  const running = row.status === "uploading" || row.status === "reading";
  if (running && Date.now() - row.updatedAt.getTime() > STALE_MINUTES * 60_000) {
    await finish(row, { status: "failed", error: "failed" });
    return { ...row, status: "failed", error: "failed" };
  }
  return row;
}

async function finish(row: Row, update: { status: "ready"; result: ReadyResult } | { status: "failed"; error: string }) {
  if (update.status === "failed") {
    // A video that couldn't be read doesn't use up a video import
    const meta = row.result as JobMeta | null;
    if (meta?.clerkUserId) await release("importVideo", meta.clerkUserId, meta.date, meta.reservation).catch(() => {});
  }
  await db
    .update(recipeImports)
    .set({
      status: update.status,
      result: update.status === "ready" ? update.result : null,
      error: update.status === "failed" ? update.error : null,
      updatedAt: new Date(),
    })
    .where(eq(recipeImports.id, row.id));
}

/**
 * Reads the uploaded video into a recipe and records the outcome on the row.
 * Runs after the response (next/server's after), so it never throws.
 */
export async function runVideoJob(importId: number): Promise<void> {
  const [row] = await db.select().from(recipeImports).where(eq(recipeImports.id, importId));
  if (!row || row.status !== "reading") return;
  try {
    const read = await readVideo(row.householdId, row.id);
    if (read.status === "too_long") return await finish(row, { status: "failed", error: "too_long" });
    if (!read.transcript && read.frames.length === 0) return await finish(row, { status: "failed", error: "not_recipe" });

    const written = await writeRecipe({
      source: "video",
      text: read.transcript ? `TRANSCRIPT:\n${read.transcript}` : undefined,
      images: read.frames,
    });
    if (!written) return await finish(row, { status: "failed", error: "not_recipe" });

    const warnings = await dietWarnings(row.userId, written.recipe.ingredients);
    await finish(row, { status: "ready", result: { recipe: written.recipe, warnings, recipeCount: written.recipeCount } });
  } catch (err) {
    console.error("[recipe-video] read failed:", err);
    await finish(row, { status: "failed", error: "failed" });
  } finally {
    await deleteVideo(row.householdId, row.id);
  }
}

/** Removes the household's import (saved, discarded, or a failure they've seen). */
export async function removeJob(householdId: number, importId: number): Promise<void> {
  await db.delete(recipeImports).where(and(eq(recipeImports.id, importId), eq(recipeImports.householdId, householdId)));
  await deleteVideo(householdId, importId);
}
