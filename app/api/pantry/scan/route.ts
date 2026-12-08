import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { analyzeKitchenPhoto, type ScanImageType } from "@/lib/kitchen-scan";
import { getQuota, release, reserve, resolveLocalDate } from "@/lib/daily-limit";

// Vision analysis can take 10-30s, so allow up to 60s on Vercel
export const maxDuration = 60;

// Vercel rejects request bodies over ~4.5MB; the app shrinks photos well below this
const MAX_IMAGE_BASE64_CHARS = 4_000_000;
const IMAGE_TYPES: ScanImageType[] = ["image/jpeg", "image/png", "image/webp"];

async function getProfile(userId: string) {
  return db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.clerkUserId, userId))
    .limit(1)
    .then((rows) => rows[0] ?? null);
}

/**
 * GET /api/pantry/scan?localDate=YYYY-MM-DD
 * How many photo scans the user has left today.
 * Returns: { limit, used, remaining } (limit and remaining are null when unlimited)
 */
export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const localDate = new URL(request.url).searchParams.get("localDate");
  return NextResponse.json(await getQuota("scan", userId, resolveLocalDate(localDate)));
}

/**
 * POST /api/pantry/scan
 * Analyzes one photo of the user's fridge, pantry, or spice rack.
 * Returns the detected items, each with the kitchen tab the AI picked for it,
 * for the user to review. Nothing is saved here: confirmed items are saved
 * with POST /api/pantry/bulk.
 *
 * Body: { image: string (base64), imageType?: "image/jpeg" | "image/png" | "image/webp",
 *         localDate?: "YYYY-MM-DD" }
 * Returns: { items: ScannedItem[], remaining: number | null }
 * Errors: 429 { code: "limit_reached" }, 422 { code: "no_items" }, 502 { code: "scan_failed" }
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

  // Accept plain base64 or a data URL
  const rawImage = typeof body.image === "string" ? body.image : "";
  const imageBase64 = rawImage.replace(/^data:image\/[a-z]+;base64,/, "");
  if (!imageBase64) {
    return NextResponse.json({ error: "A photo is required" }, { status: 400 });
  }
  if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
    return NextResponse.json({ error: "Photo is too large" }, { status: 413 });
  }
  const imageType: ScanImageType = IMAGE_TYPES.includes(body.imageType as ScanImageType)
    ? (body.imageType as ScanImageType)
    : "image/jpeg";

  const profile = await getProfile(userId);
  if (!profile) {
    return NextResponse.json({ error: "Profile not found" }, { status: 404 });
  }

  const date = resolveLocalDate(body.localDate);
  const reservation = await reserve("scan", userId, date);
  if (reservation === "limit_reached") {
    return NextResponse.json(
      { error: "You've used all of today's photo scans. You can scan again tomorrow.", code: "limit_reached" },
      { status: 429 }
    );
  }

  try {
    const items = await analyzeKitchenPhoto({ imageBase64, imageType });
    if (items.length === 0) {
      // A photo with nothing recognizable doesn't use up a scan
      await release("scan", userId, date, reservation);
      return NextResponse.json(
        { error: "We couldn't spot any food in that photo. Try a closer, well-lit shot.", code: "no_items" },
        { status: 422 }
      );
    }
    const { remaining } = await getQuota("scan", userId, date);
    return NextResponse.json({ items, remaining });
  } catch (err) {
    // A failed scan doesn't use up a scan either
    await release("scan", userId, date, reservation);
    console.error("Kitchen scan error:", err);
    return NextResponse.json(
      { error: "We couldn't analyze that photo. Please try again.", code: "scan_failed" },
      { status: 502 }
    );
  }
}
