import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { recipeImports } from "@/lib/db/schema";
import { requireHousehold } from "@/lib/households";
import { clientIp, limitResponse, release, reserve, resolveUserDate } from "@/lib/daily-limit";
import { currentJob, jobView, removeJob, type JobMeta } from "@/lib/recipe-video-jobs";
import { MAX_VIDEO_SECONDS, videoUpload } from "@/lib/recipe-video";
import { localDate, readBody } from "@/lib/validate";

const StartBody = z.object({
  /** From the phone's video picker; checked again on the server after upload */
  durationSeconds: z.number().nonnegative().max(24 * 3600),
  contentType: z.string().regex(/^video\/[a-z0-9.+-]+$/i).max(60).optional(),
  localDate: localDate.optional(),
});

/**
 * GET /api/recipes/import/video
 * The household's video import, for the Cookbook card: { import: JobView | null }.
 */
export async function GET() {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const row = await currentJob(ctx.householdId);
  return NextResponse.json({ import: row ? jobView(row) : null });
}

/**
 * POST /api/recipes/import/video
 * Starts a video import: claims one of today's video imports and returns a one-time address
 * the phone uploads the video to. Then POST /api/recipes/import/video/{id} starts the read.
 * Body: { durationSeconds, localDate }
 * Returns: { importId, uploadUrl, uploadHeaders }: PUT the video's bytes there with those headers
 * Errors: 400 { code: "too_long" } (over 3 minutes; not counted), 409 { code: "busy" } (the household
 * already has a video being read or waiting to be checked), 429 { code: "limit_reached" | "too_fast" }
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { userId, profile, householdId } = ctx;

  const parsed = await readBody(request, StartBody);
  if ("response" in parsed) return parsed.response;
  if (parsed.data.durationSeconds > MAX_VIDEO_SECONDS + 1) {
    return NextResponse.json({ error: "Videos can be up to 3 minutes.", code: "too_long" }, { status: 400 });
  }

  // One video at a time per household (the Cookbook card is shared)
  const existing = await currentJob(householdId);
  if (existing && existing.status !== "failed") {
    return NextResponse.json({ error: "Wait for the video you're importing to finish.", code: "busy" }, { status: 409 });
  }

  const date = await resolveUserDate(userId, parsed.data.localDate);
  const reservation = await reserve("importVideo", userId, date, clientIp(request));
  const refused = limitResponse("importVideo", reservation);
  if (refused) return refused;

  try {
    // A failure they've already seen makes way for the new import
    if (existing) await removeJob(householdId, existing.id);
    const meta: JobMeta = { clerkUserId: userId, date, reservation };
    const [row] = await db
      .insert(recipeImports)
      .values({ householdId, userId: profile.id, status: "uploading", result: meta })
      .returning();
    const upload = await videoUpload(householdId, row.id, parsed.data.contentType ?? "video/mp4");
    return NextResponse.json({ importId: row.id, uploadUrl: upload.url, uploadHeaders: upload.headers });
  } catch (err) {
    await release("importVideo", userId, date, reservation);
    console.error("Video import start error:", err);
    return NextResponse.json({ error: "We couldn't start that import. Please try again.", code: "import_failed" }, { status: 502 });
  }
}
