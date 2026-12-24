/**
 * Reading a pasted link for recipe import: which kind of link it is, a TikTok caption
 * (TikTok's public oEmbed lookup), or a recipe web page (the schema.org Recipe data sites
 * publish for search engines, else the page's text).
 *
 * The server fetches whatever address someone pastes, so every fetch here goes through
 * safeFetch: web addresses only, never this server's own network, a time limit and a size cap.
 */

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type LinkKind = "tiktok" | "instagram" | "web";

export interface SourceCredit {
  url: string;
  /** "@lindsay.cooks" for TikTok, the site's own name for pages ("NYT Cooking") */
  name: string;
}

export type ReadLink =
  | { status: "read"; text: string; source: "page" | "caption"; credit: SourceCredit }
  | { status: "needs_video"; platform: "tiktok" | "instagram"; credit: SourceCredit | null }
  | { status: "unreachable" };

const TIMEOUT_MS = 10_000;
const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 5;
const MAX_PAGE_TEXT = 30_000;
/** A caption this short can't hold a recipe; ask for the video instead */
const MIN_CAPTION_CHARS = 60;
const USER_AGENT = "Mozilla/5.0 (compatible; GrovrRecipeImport/1.0; +https://grovr.app)";

/** The pasted text as a web address, or null if it isn't one. Adds https:// to "example.com/x". */
export function parseLink(input: string): URL | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
}

function host(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
}

export function linkKind(url: URL): LinkKind {
  const h = host(url);
  if (h === "tiktok.com" || h.endsWith(".tiktok.com")) return "tiktok";
  if (h === "instagram.com" || h.endsWith(".instagram.com") || h === "instagr.am") return "instagram";
  return "web";
}

// ── Safe fetching ──

/** Private, loopback, link-local, carrier-grade NAT and metadata addresses: never fetched. */
function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 6) {
    const a = address.toLowerCase();
    if (a === "::1" || a === "::") return true;
    if (a.startsWith("fc") || a.startsWith("fd") || a.startsWith("fe8") || a.startsWith("fe9") || a.startsWith("fea") || a.startsWith("feb")) return true;
    const mapped = a.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }
  const [a, b] = address.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
}

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("not a web address");
  if (url.port && url.port !== "80" && url.port !== "443") throw new Error("unusual port");
  const name = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(name) ? [name] : (await lookup(name, { all: true })).map((r) => r.address);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new Error("private address");
}

/**
 * GET with the checks above on every hop of a redirect. Returns the final address and
 * the body as text, cut at MAX_BYTES. Throws when the site can't be reached or refuses.
 */
async function safeFetch(start: URL, accept: string): Promise<{ url: URL; body: string }> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": USER_AGENT, accept, "accept-language": "en-US,en;q=0.9" },
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get("location");
      await res.body?.cancel();
      if (!next) throw new Error("redirect without a location");
      url = new URL(next, url);
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`status ${res.status}`);

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    await reader.cancel().catch(() => {});
    return { url, body: new TextDecoder().decode(Buffer.concat(chunks).subarray(0, MAX_BYTES)) };
  }
  throw new Error("too many redirects");
}

// ── TikTok ──

/** The caption and creator from a TikTok video page's own data (what link previews use), or null */
function tiktokPageCaption(html: string): { caption: string; handle: string | null } | null {
  const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const data = JSON.parse(m[1]);
    const item = data?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    if (!item || typeof item.desc !== "string") return null;
    const handle = typeof item.author?.uniqueId === "string" && item.author.uniqueId ? `@${item.author.uniqueId}` : null;
    return { caption: item.desc.trim(), handle };
  } catch {
    return null;
  }
}

/**
 * The caption and creator of a public TikTok. Reads the video page the person pasted (short links
 * are followed there); TikTok's oEmbed lookup is a backup, though since Dec 2026 it no longer
 * returns the caption.
 */
async function readTikTok(url: URL): Promise<ReadLink> {
  let page: { url: URL; body: string } | null = null;
  try {
    page = await safeFetch(url, "text/html");
  } catch {
    /* try the lookup below */
  }
  const videoUrl = page?.url ?? url;
  const creditUrl = `${videoUrl.origin}${videoUrl.pathname}`; // without the share tracking (?_r, ?_t)

  let found = page ? tiktokPageCaption(page.body) : null;
  if (!found) {
    try {
      const lookupUrl = new URL("https://www.tiktok.com/oembed");
      lookupUrl.searchParams.set("url", creditUrl);
      const data = JSON.parse((await safeFetch(lookupUrl, "application/json")).body) as Record<string, unknown>;
      const caption = typeof data.title === "string" ? data.title.trim() : "";
      const id = typeof data.author_unique_id === "string" && data.author_unique_id ? `@${data.author_unique_id}` : null;
      if (caption || id) found = { caption, handle: id };
    } catch {
      if (!page) return { status: "unreachable" };
    }
  }

  // The handle is also in the address: tiktok.com/@name/video/123
  const handle = found?.handle ?? videoUrl.pathname.match(/\/(@[\w.]+)\//)?.[1] ?? "TikTok";
  const credit = { url: creditUrl, name: handle };
  const caption = found?.caption ?? "";
  if (caption.length < MIN_CAPTION_CHARS) return { status: "needs_video", platform: "tiktok", credit };
  return { status: "read", text: caption, source: "caption", credit };
}

// ── Web pages ──

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decodeEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z#0-9]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

function metaContent(html: string, property: string): string | null {
  const tag = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${property}["'][^>]*>`, "i"))?.[0];
  const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
  return content ? decodeEntities(content).trim() : null;
}

/** Every schema.org Recipe object in the page's JSON-LD blocks. */
function findRecipes(html: string): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    const type = obj["@type"];
    if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) found.push(obj);
    if (obj["@graph"]) visit(obj["@graph"]);
  };
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visit(JSON.parse(m[1].trim()));
    } catch {
      /* a broken block on the page: skip it */
    }
  }
  return found;
}

/** "PT1H15M" → "1 hr 15 min" */
function isoDuration(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = value.match(/^P(?:\d+D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m || (!m[1] && !m[2])) return null;
  return [m[1] && `${m[1]} hr`, m[2] && `${m[2]} min`].filter(Boolean).join(" ");
}

function stepsText(value: unknown): string[] {
  if (typeof value === "string") return [decodeEntities(value.replace(/<[^>]+>/g, " "))];
  if (Array.isArray(value)) return value.flatMap(stepsText);
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    if (o.itemListElement) return stepsText(o.itemListElement); // HowToSection
    if (typeof o.text === "string") return stepsText(o.text);
    if (typeof o.name === "string") return stepsText(o.name);
  }
  return [];
}

/** The recipe data as plain text for the recipe writer: it normalizes the ingredients. */
function recipeDataText(r: Record<string, unknown>): string {
  const list = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).filter((x): x is string => typeof x === "string").map(decodeEntities);
  const yields = list(r.recipeYield)[0] ?? (typeof r.recipeYield === "number" ? String(r.recipeYield) : "");
  return [
    `Name: ${typeof r.name === "string" ? decodeEntities(r.name) : ""}`,
    typeof r.description === "string" ? `Description: ${decodeEntities(r.description)}` : "",
    isoDuration(r.totalTime) ? `Total time: ${isoDuration(r.totalTime)}` : isoDuration(r.cookTime) ? `Cook time: ${isoDuration(r.cookTime)}` : "",
    yields ? `Yield: ${yields}` : "",
    `Ingredients:\n${list(r.recipeIngredient).map((i) => `- ${i}`).join("\n")}`,
    `Steps:\n${stepsText(r.recipeInstructions).map((s, i) => `${i + 1}. ${s.trim()}`).join("\n")}`,
  ].filter(Boolean).join("\n");
}

function pageText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|li|h\d|div|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, MAX_PAGE_TEXT);
}

async function readPage(url: URL): Promise<ReadLink> {
  let page: { url: URL; body: string };
  try {
    page = await safeFetch(url, "text/html,application/xhtml+xml");
  } catch {
    return { status: "unreachable" };
  }
  const html = page.body;
  const siteName = metaContent(html, "og:site_name") ?? host(page.url);
  const credit = { url: page.url.toString(), name: siteName };
  const recipes = findRecipes(html);
  if (recipes.length > 0) {
    const note = recipes.length > 1 ? `\n(The page has ${recipes.length} recipes; this is the first.)` : "";
    return { status: "read", text: recipeDataText(recipes[0]) + note, source: "page", credit };
  }
  return { status: "read", text: pageText(html), source: "page", credit };
}

/** Reads a pasted link: Instagram always needs the video; TikTok reads the caption; anything else reads the page. */
export async function readLink(url: URL): Promise<ReadLink> {
  const kind = linkKind(url);
  if (kind === "instagram") return { status: "needs_video", platform: "instagram", credit: null };
  if (kind === "tiktok") return readTikTok(url);
  return readPage(url);
}
