/**
 * Video recipe import: the phone uploads a saved video (TikTok, Instagram, anything) straight to
 * Vercel Blob with a one-time signed address, then the server reads it in the background:
 * the soundtrack becomes a transcript, about 10 still frames carry any on-screen text, and the
 * recipe writer turns both into a recipe. The video is deleted once it's read: Grovr keeps the
 * recipe, never the video.
 */

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { del, issueSignedToken, presignUrl } from "@vercel/blob";
import ffmpegPath from "ffmpeg-static";
import { toFile } from "openai";
import { getOpenAI } from "@/lib/openai";
import type { ImageInput } from "@/lib/recipe-import";

const run = promisify(execFile);

/** Runs one step; a failure names the step, so a failed import says where it broke */
async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`${name}: ${detail}`.slice(0, 500));
  }
}

/** The design's limit: longer videos are turned away before anything is uploaded */
export const MAX_VIDEO_SECONDS = 180;
/** A 3-minute phone video at full quality; the app also asks iOS for a smaller export */
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
const FRAMES = 10;
const FRAME_WIDTH = 768;
const UPLOAD_MINUTES = 15;
export const TRANSCRIBE_MODEL = "gpt-4o-mini-transcribe";

/** Private unless the store was made public; uploads are never listed or linked anywhere */
const ACCESS = process.env.BLOB_ACCESS === "public" ? "public" : "private";

function blobPath(householdId: number, importId: number): string {
  return `recipe-imports/${householdId}/${importId}.mp4`;
}

/**
 * The store's id: BLOB_STORE_ID when the store is connected with Vercel's own sign-in (OIDC),
 * else from the read-write token ("vercel_blob_rw_<storeId>_<secret>"). @vercel/blob accepts either.
 */
function storeId(): string {
  const id = process.env.BLOB_STORE_ID?.trim() || process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3] || "";
  return id.replace(/^store_/, "");
}

/**
 * A one-time address the phone PUTs the video to, and the headers to send with it: the ones
 * @vercel/blob's own client sends (it can't run in React Native). No Blob token on the phone.
 */
export async function videoUpload(householdId: number, importId: number, contentType: string): Promise<{ url: string; headers: Record<string, string> }> {
  return {
    url: await videoUploadUrl(householdId, importId),
    headers: {
      "x-api-version": "13",
      "x-vercel-blob-store-id": storeId(),
      "x-vercel-blob-access": ACCESS,
      "x-content-type": contentType,
      "x-allow-overwrite": "1",
      "content-type": contentType,
    },
  };
}

async function videoUploadUrl(householdId: number, importId: number): Promise<string> {
  const pathname = blobPath(householdId, importId);
  const validUntil = Date.now() + UPLOAD_MINUTES * 60_000;
  const token = await issueSignedToken({ pathname, operations: ["put"], validUntil });
  const { presignedUrl } = await presignUrl(token, {
    operation: "put",
    access: ACCESS,
    pathname,
    validUntil,
    allowedContentTypes: ["video/*"],
    maximumSizeInBytes: MAX_VIDEO_BYTES,
    allowOverwrite: true,
    // A video that's never read (the phone gave up) is deleted by Blob itself
    ttlDays: 1,
  });
  return presignedUrl;
}

async function downloadVideo(householdId: number, importId: number, to: string): Promise<void> {
  const pathname = blobPath(householdId, importId);
  const token = await issueSignedToken({ pathname, operations: ["get"], validUntil: Date.now() + 10 * 60_000 });
  const { presignedUrl } = await presignUrl(token, { operation: "get", access: ACCESS, pathname });
  const res = await fetch(presignedUrl, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`video download failed: ${res.status}`);
  await writeFile(to, Buffer.from(await res.arrayBuffer()));
}

export async function deleteVideo(householdId: number, importId: number): Promise<void> {
  try {
    const pathname = blobPath(householdId, importId);
    const token = await issueSignedToken({ pathname, operations: ["delete"], validUntil: Date.now() + 5 * 60_000 });
    const { presignedUrl } = await presignUrl(token, { operation: "delete", access: ACCESS, pathname });
    const res = await fetch(presignedUrl, { method: "DELETE" });
    if (!res.ok) await del(pathname);
  } catch (err) {
    // Blob deletes it after a day anyway (ttlDays)
    console.error("[recipe-video] couldn't delete video:", err);
  }
}

/**
 * Where the ffmpeg binary is. ffmpeg-static's own answer, if that file exists; otherwise the copy
 * shipped with the function (next.config's outputFileTracingIncludes), relative to where it runs.
 */
function ffmpegBinary(): string {
  const candidates = [ffmpegPath, join(process.cwd(), "node_modules", "ffmpeg-static", "ffmpeg")];
  const found = candidates.find((p): p is string => !!p && existsSync(p));
  if (!found) throw new Error(`ffmpeg isn't available (looked in ${candidates.filter(Boolean).join(", ")})`);
  return found;
}

async function ffmpeg(args: string[]): Promise<void> {
  await run(ffmpegBinary(), ["-hide_banner", "-loglevel", "error", ...args], { timeout: 60_000 });
}

/** Length in seconds, read from ffmpeg's own report (there's no ffprobe in ffmpeg-static) */
async function durationSeconds(video: string): Promise<number | null> {
  try {
    await run(ffmpegBinary(), ["-hide_banner", "-i", video], { timeout: 20_000 });
  } catch (err) {
    // ffmpeg exits with an error when given no output, but prints the duration first
    const m = String((err as { stderr?: string }).stderr ?? "").match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
    if (m) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  }
  return null;
}

export type VideoRead =
  | { status: "read"; transcript: string; frames: ImageInput[] }
  | { status: "too_long" };

/**
 * Downloads the uploaded video, pulls its soundtrack (as a small mono mp3) and about 10 frames,
 * and transcribes the soundtrack. Throws on any failure. Always cleans up its temp files.
 */
export async function readVideo(householdId: number, importId: number): Promise<VideoRead> {
  const dir = await mkdtemp(join(tmpdir(), "grovr-video-"));
  try {
    const video = join(dir, "video");
    await step("download", () => downloadVideo(householdId, importId, video));
    return await readVideoFile(video, dir);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** The reading itself, on a video already on disk; working files go in `dir`. Exported for tests. */
export async function readVideoFile(video: string, dir: string): Promise<VideoRead> {
  {
    const seconds = await durationSeconds(video);
    // A little slack for how the phone rounds; the app checks the limit too
    if (seconds !== null && seconds > MAX_VIDEO_SECONDS + 5) return { status: "too_long" };
    const every = Math.max(1, (seconds ?? 60) / FRAMES);

    const audio = join(dir, "audio.mp3");
    const [hasAudio] = await Promise.all([
      ffmpeg(["-i", video, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", audio]).then(
        () => true,
        () => false // a silent video: frames and caption only
      ),
      step("frames", () =>
        ffmpeg(["-i", video, "-vf", `fps=1/${every.toFixed(2)},scale=${FRAME_WIDTH}:-2`, "-frames:v", String(FRAMES), "-q:v", "5", join(dir, "frame-%02d.jpg")])
      ),
    ]);

    let transcript = "";
    if (hasAudio) {
      const result = await step("transcribe", async () =>
        getOpenAI().audio.transcriptions.create({
          model: TRANSCRIBE_MODEL,
          file: await toFile(await readFile(audio), "audio.mp3", { type: "audio/mpeg" }),
        })
      );
      transcript = result.text.trim();
    }

    const names = (await readdir(dir)).filter((n) => n.startsWith("frame-")).sort();
    const frames: ImageInput[] = await Promise.all(
      names.map(async (n) => ({ base64: (await readFile(join(dir, n))).toString("base64"), type: "image/jpeg" as const }))
    );
    return { status: "read", transcript, frames };
  }
}
