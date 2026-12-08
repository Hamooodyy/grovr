/**
 * Kitchen scan eval: runs a folder of kitchen photos through one or more
 * vision models and writes a side-by-side HTML report.
 *
 * Folder layout (folder names just need to contain fridge / pantry / spice):
 *   <evalDir>/Fridge/*.jpg|png|webp|heic
 *   <evalDir>/Pantry/...
 *   <evalDir>/Spice Rack/...
 *
 * Usage (macOS, needs `sips` to resize photos like the app does):
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/eval-kitchen-scan.ts \
 *     "<evalDir>" [model1,model2] [photosPerArea]
 *
 * Models default to the app's SCAN_MODEL. photosPerArea runs only the first N photos
 * (alphabetically) in each folder, for a cheaper check.
 * Writes <evalDir>/results/<timestamp>/report.html and results.json.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { analyzeKitchenPhoto, SCAN_MODEL, type ScannedItem } from "@/lib/kitchen-scan";
import type { PantryCategory } from "@/lib/types";

const MAX_EDGE = 1536; // same as the app will send
const CONCURRENCY = 4;
const IMAGE_EXT = /\.(jpe?g|png|webp|heic)$/i;

interface Photo {
  file: string; // absolute path to the original
  area: PantryCategory;
}

interface RunResult {
  model: string;
  items: ScannedItem[];
  seconds: number;
  error: string | null;
}

function areaFor(folderName: string): PantryCategory | null {
  const name = folderName.toLowerCase();
  if (name.includes("fridge")) return "fridge";
  if (name.includes("spice")) return "spice";
  if (name.includes("pantry")) return "pantry";
  return null;
}

function findPhotos(evalDir: string, perArea: number | null): Photo[] {
  const photos: Photo[] = [];
  for (const entry of readdirSync(evalDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const area = areaFor(entry.name);
    if (!area) continue;
    const dir = path.join(evalDir, entry.name);
    const files = readdirSync(dir).filter((f) => IMAGE_EXT.test(f)).sort();
    for (const file of perArea ? files.slice(0, perArea) : files) {
      photos.push({ file: path.join(dir, file), area });
    }
  }
  return photos;
}

/** Converts to JPEG at quality 70, shrinking (never enlarging) to MAX_EDGE, like the app. */
function toAppJpeg(file: string, workDir: string, index: number): string {
  const out = path.join(workDir, `${index}.jpg`);
  const info = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], { encoding: "utf8" });
  const dims = [...info.matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1]));
  const args = ["-s", "format", "jpeg", "-s", "formatOptions", "70"];
  if (Math.max(...dims) > MAX_EDGE) args.push("-Z", String(MAX_EDGE));
  execFileSync("sips", [...args, file, "--out", out], { stdio: "ignore" });
  return readFileSync(out).toString("base64");
}

async function runOne(imageBase64: string, model: string): Promise<RunResult> {
  const start = Date.now();
  try {
    const items = await analyzeKitchenPhoto({ imageBase64, imageType: "image/jpeg", model });
    return { model, items, seconds: (Date.now() - start) / 1000, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { model, items: [], seconds: (Date.now() - start) / 1000, error: message };
  }
}

/** Runs tasks with at most `limit` in flight at once. */
async function pool<T>(tasks: Array<() => Promise<T>>, limit: number): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await tasks[i]();
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}

const escape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderReport(
  evalDir: string,
  outDir: string,
  models: string[],
  rows: Array<{ photo: Photo; runs: RunResult[] }>
): string {
  const areas: PantryCategory[] = ["fridge", "pantry", "spice"];
  const summaryRows = models
    .map((model) => {
      const cells = areas.map((area) => {
        const runs = rows.filter((r) => r.photo.area === area).map((r) => r.runs.find((x) => x.model === model)!);
        const ok = runs.filter((r) => !r.error);
        const items = ok.flatMap((r) => r.items);
        const avgItems = ok.length ? (items.length / ok.length).toFixed(1) : "–";
        const avgSec = ok.length ? (ok.reduce((s, r) => s + r.seconds, 0) / ok.length).toFixed(1) : "–";
        const guessPct = items.length
          ? Math.round((items.filter((i) => i.confidence === "guess").length / items.length) * 100)
          : 0;
        const otherPct = items.length
          ? Math.round((items.filter((i) => i.category !== area).length / items.length) * 100)
          : 0;
        const errors = runs.length - ok.length;
        return `<td>${avgItems} items · ${avgSec}s · ${guessPct}% to review · ${otherPct}% in another tab${errors ? ` · <b>${errors} failed</b>` : ""}</td>`;
      });
      return `<tr><th>${escape(model)}</th>${cells.join("")}</tr>`;
    })
    .join("");

  const photoRows = rows
    .map(({ photo, runs }) => {
      const src = path.relative(outDir, photo.file).split(path.sep).map(encodeURIComponent).join("/");
      const cols = runs
        .map((run) => {
          const body = run.error
            ? `<p class="err">Failed: ${escape(run.error)}</p>`
            : `<ul>${run.items
                .map(
                  (i) =>
                    `<li class="${i.confidence}">${escape(i.name)} <span>${i.quantity} ${escape(i.unit)}</span>${
                      i.category !== photo.area ? ` <em>→ ${i.category}</em>` : ""
                    }</li>`
                )
                .join("")}</ul>`;
          return `<td><h3>${escape(run.model)} <small>${run.items.length} items · ${run.seconds.toFixed(1)}s</small></h3>${body}</td>`;
        })
        .join("");
      return `<tr><td class="photo"><a href="${src}" target="_blank"><img src="${src}" loading="lazy"></a>
        <div class="cap">${photo.area} · ${escape(path.basename(photo.file))}</div></td>${cols}</tr>`;
    })
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kitchen scan eval</title>
<style>
body{font:14px/1.4 -apple-system,system-ui,sans-serif;margin:24px;color:#222}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ddd;padding:8px;vertical-align:top;text-align:left}
.photo{width:360px}.photo img{width:360px;border-radius:6px}.cap{color:#777;font-size:12px;word-break:break-all}
h3{margin:0 0 6px;font-size:14px}h3 small{color:#777;font-weight:normal}
ul{margin:0;padding-left:18px;columns:2}li span{color:#777}li.guess{color:#b06000}li em{color:#2a6ebb;font-style:normal;font-size:12px}
.err{color:#c00}.legend{color:#777}
</style></head><body>
<h1>Kitchen scan eval</h1>
<p class="legend">${rows.length} photos from ${escape(evalDir)} · <span style="color:#b06000">orange = AI's guess</span> (goes in the review screen's "Take a look" section) · <span style="color:#2a6ebb">→ tab</span> = AI put it in a different tab than the photo's folder</p>
<h2>Summary (averages per photo)</h2>
<table><tr><th></th><th>Fridge</th><th>Pantry</th><th>Spices</th></tr>${summaryRows}</table>
<h2>Photos</h2>
<table>${photoRows}</table>
</body></html>`;
}

async function main() {
  const evalDir = process.argv[2];
  if (!evalDir) {
    console.error("Usage: eval-kitchen-scan.ts <evalDir> [model1,model2] [photosPerArea]");
    process.exit(1);
  }
  const models = process.argv[3] ? process.argv[3].split(",") : [SCAN_MODEL];
  const perArea = process.argv[4] ? Number(process.argv[4]) : null;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const outDir = path.join(evalDir, "results", stamp);
  mkdirSync(outDir, { recursive: true });
  const workDir = mkdtempSync(path.join(tmpdir(), "kitchen-eval-"));

  const photos = findPhotos(evalDir, perArea);
  console.log(`${photos.length} photos × ${models.length} models`);
  const images = photos.map((p, i) => toAppJpeg(p.file, workDir, i));

  let done = 0;
  const total = photos.length * models.length;
  const tasks = photos.flatMap((photo, i) =>
    models.map((model) => async () => {
      const result = await runOne(images[i], model);
      done++;
      console.log(`[${done}/${total}] ${model} ${path.basename(photo.file).slice(0, 40)} → ${result.error ? "FAILED" : `${result.items.length} items`} (${result.seconds.toFixed(1)}s)`);
      return { photoIndex: i, result };
    })
  );
  const flat = await pool(tasks, CONCURRENCY);

  const rows = photos.map((photo, i) => ({
    photo,
    runs: models.map((m) => flat.find((f) => f.photoIndex === i && f.result.model === m)!.result),
  }));

  writeFileSync(path.join(outDir, "results.json"), JSON.stringify(rows, null, 2));
  writeFileSync(path.join(outDir, "report.html"), renderReport(evalDir, outDir, models, rows));
  console.log(`Report: ${path.join(outDir, "report.html")}`);
}

main();
