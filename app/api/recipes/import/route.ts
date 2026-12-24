import { NextResponse } from "next/server";
import { z } from "zod";
import { requireHousehold } from "@/lib/households";
import { requireUser } from "@/lib/auth";
import { clientIp, getQuota, limitResponse, release, reserve, resolveUserDate } from "@/lib/daily-limit";
import { dietWarnings, writeRecipe, type ImageInput, type ImportSource } from "@/lib/recipe-import";
import { parseLink, readLink, type SourceCredit } from "@/lib/recipe-sources";
import { localDate, readBody } from "@/lib/validate";

// Fetching a page and writing the recipe usually takes 3-10s; a photo can take longer
export const maxDuration = 60;

// Vercel rejects request bodies over ~4.5MB; the app shrinks photos well below this
const MAX_IMAGE_BASE64_CHARS = 4_000_000;
/** Shorter pasted text that isn't a link can't be a recipe (the app keeps Read recipe disabled too) */
const MIN_TEXT_CHARS = 20;
const MAX_TEXT_CHARS = 30_000;

const ImportBody = z.discriminatedUnion("kind", [
  // A link or recipe text from the paste box: the server tells which
  z.object({ kind: z.literal("paste"), text: z.string().trim().min(1).max(MAX_TEXT_CHARS), localDate: localDate.optional() }),
  z.object({
    kind: z.literal("photo"),
    image: z.string().min(1),
    imageType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
    localDate: localDate.optional(),
  }),
]);

/**
 * GET /api/recipes/import?localDate=YYYY-MM-DD
 * Imports left today, for the count above Read recipe and the video row.
 * Returns: { import: Quota, importVideo: Quota }
 */
export async function GET(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const date = await resolveUserDate(user.userId, new URL(request.url).searchParams.get("localDate"));
  const [links, videos] = await Promise.all([getQuota("import", user.userId, date), getQuota("importVideo", user.userId, date)]);
  return NextResponse.json({ import: links, importVideo: videos });
}

/**
 * POST /api/recipes/import
 * Reads a pasted link or recipe text, or a photo, and writes it up as a recipe for the
 * person to check. Nothing is saved here: the review screen saves with POST /api/recipes/save.
 *
 * Body: { kind: "paste", text } | { kind: "photo", image (base64), imageType? }, plus localDate
 * Returns (200), by status:
 *   ready:       { recipe, credit: { url, name } | null, warnings: DietWarning[], recipeCount, remaining }
 *   needs_video: { platform: "tiktok" | "instagram", credit }  the recipe isn't in the caption / Instagram can't be read
 *   not_recipe:  {}  nothing recipe-like found
 *   unreachable: {}  the site couldn't be reached or refused
 * Only "ready" uses up an import.
 * Errors: 429 { code: "limit_reached" | "too_fast" }, 502 { code: "import_failed" }
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { userId, profile } = ctx;

  const parsed = await readBody(request, ImportBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  // Sorted out before anything is counted
  let link: URL | null = null;
  let images: ImageInput[] = [];
  if (body.kind === "paste") {
    link = parseLink(body.text);
    if (!link && body.text.length < MIN_TEXT_CHARS) {
      return NextResponse.json({ error: "Paste a link or the whole recipe." }, { status: 400 });
    }
    // Instagram can't be read: answer at once, without using an import
    if (link && /(^|\.)instagram\.com$|^instagr\.am$/i.test(link.hostname)) {
      return NextResponse.json({ status: "needs_video", platform: "instagram", credit: null });
    }
  } else {
    const base64 = body.image.replace(/^data:image\/[a-z]+;base64,/, "");
    if (base64.length > MAX_IMAGE_BASE64_CHARS) return NextResponse.json({ error: "Photo is too large" }, { status: 413 });
    images = [{ base64, type: body.imageType ?? "image/jpeg" }];
  }

  const date = await resolveUserDate(userId, body.localDate);
  const reservation = await reserve("import", userId, date, clientIp(request));
  const refused = limitResponse("import", reservation);
  if (refused) return refused;
  const giveBack = () => release("import", userId, date, reservation);

  try {
    let source: ImportSource;
    let text: string | undefined;
    let credit: SourceCredit | null = null;
    if (link) {
      const read = await readLink(link);
      if (read.status !== "read") {
        await giveBack();
        return NextResponse.json(read);
      }
      source = read.source;
      text = read.text;
      credit = read.credit;
    } else if (body.kind === "paste") {
      source = "text";
      text = body.text;
    } else {
      source = "photo";
    }

    const written = await writeRecipe({ source, text, images });
    if (!written) {
      await giveBack();
      // A TikTok caption without the recipe: the video has it
      if (source === "caption" && credit) return NextResponse.json({ status: "needs_video", platform: "tiktok", credit });
      return NextResponse.json({ status: "not_recipe" });
    }

    const [warnings, { remaining }] = await Promise.all([
      dietWarnings(profile.id, written.recipe.ingredients),
      getQuota("import", userId, date),
    ]);
    return NextResponse.json({
      status: "ready",
      recipe: written.recipe,
      credit,
      warnings,
      recipeCount: written.recipeCount,
      remaining,
    });
  } catch (err) {
    await giveBack();
    console.error("Recipe import error:", err);
    return NextResponse.json({ error: "We couldn't read that recipe. Please try again.", code: "import_failed" }, { status: 502 });
  }
}
