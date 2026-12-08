/**
 * Kitchen photo analysis: sends one photo of a fridge, pantry, or spice rack
 * to a vision model and returns the ingredients it can see, each with the
 * kitchen tab (fridge / pantry / spice) it belongs in.
 *
 * The photo is only held in memory for the request. It is never stored.
 */

import OpenAI from "openai";
import { normalizeUnit } from "@/lib/units";
import { inferCategory } from "@/lib/freshness";
import type { PantryCategory } from "@/lib/types";

/**
 * Vision model for scans. Picked over gpt-6-luna after a 51-photo eval (Dec 2026):
 * Sol found far more items with specific names (Luna found 2 of ~60 jars in one spice photo),
 * at ~16-18s and roughly 3-5¢ per scan. Re-run scripts/eval-kitchen-scan.ts before changing it.
 */
export const SCAN_MODEL = "gpt-6.1-sol";

/** Units the AI may use: the same list as the Kitchen tab's unit picker. */
export const SCAN_UNITS = [
  "ct",
  "oz", "lbs", "g",
  "tsp", "tbsp", "cup", "fl oz", "pint", "quart", "gallon", "mL", "L",
  "clove", "slice", "can", "stick", "head", "sprig",
  "dozen", "bunch",
] as const;

// Same as the bulk-add route's limit, so a full scan can always be saved in one go
const MAX_ITEMS = 60;

export type ScanImageType = "image/jpeg" | "image/png" | "image/webp";

export interface ScannedItem {
  name: string;
  quantity: number;
  unit: string;
  category: PantryCategory;
  /**
   * How sure the AI is about WHAT the item is (not how much there is):
   * "sure" goes in the main list, "guess" goes in the review screen's "Take a look" section.
   * Items it can't identify at all are left out.
   */
  confidence: "sure" | "guess";
}

const AREAS: PantryCategory[] = ["fridge", "pantry", "spice"];

function buildPrompt(): string {
  return `You are helping someone fill in a kitchen inventory app. This photo shows part of their kitchen storage:
a fridge or freezer, a pantry or cupboard, or a spice rack or drawer (or a mix).
List every food, drink, and cooking ingredient stored there that you can see.

RULES:
- Only list items that are stored in the fridge, pantry, cupboard, or spice rack shown. Skip things that are just sitting out, such as items on a nearby counter or table.
- Only list items you can actually see. Do not guess what might be hidden behind other items.
- If you have no real idea what an item is (an unlabeled container, an unreadable jar, a bag you can't make out), leave it out entirely.
- Skip anything that isn't food: appliances, dishes, empty containers, cleaning products, medicine, pet food.
- "name" is the item as it would appear on a shopping list. Start with the brand when you can read it, then the product.
  Use the brand's normal capitalization and lowercase for the rest. If no brand is readable, just name the product.
  GOOD: "Heinz ketchup", "Dr Pepper Zero Sugar", "Kirkland whole milk", "cheddar cheese", "ground cumin", "eggs", "red bell pepper"
  BAD: "sauce", "jar", "assorted vegetables", "diet pepper soda" (when the Dr Pepper label is readable)
- Be as specific as the photo allows ("ground cinnamon", not "spice").
- List each distinct item once. Combine repeats: 3 apples is one entry with quantity 3.
- quantity and unit describe how much they have:
  - If the package size is readable on the label, use it (e.g. 16 oz, 1 gallon, 32 fl oz).
  - Otherwise count packages or pieces with "ct" (e.g. 2 ct for two jars of salsa, 6 ct for six eggs).
  - Use "dozen" only for a full closed egg carton, "bunch" for bunches of herbs or greens, "head" for lettuce, cabbage, or garlic.
  - Each spice jar is 1 ct unless its size is readable.
- confidence is ONLY about what the item is, never about how much there is:
  - "sure": you can tell what it is (readable label, or unmistakable like eggs, lemons, cans of cola). Use "sure" even if the count or size is a rough estimate.
  - "guess": you have a reasonable idea but could be wrong (e.g. a pink meat package that is probably chicken, a jar that is probably minced garlic, a half-readable spice label).
- area is the Grovr kitchen tab each item belongs in, based on what the item is and where it's stored:
  - "fridge": anything in a fridge or freezer.
  - "spice": dried herbs, spices, spice blends, and seasonings, wherever they're stored.
  - "pantry": everything else that's shelf-stable (cans, pasta, rice, flour, oils, sauces, snacks, drinks stored at room temperature).
- If the photo doesn't show any food, return an empty list.`;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          quantity: { type: "number" },
          unit: { type: "string", enum: [...SCAN_UNITS] },
          confidence: { type: "string", enum: ["sure", "guess"] },
          area: { type: "string", enum: AREAS },
        },
        required: ["name", "quantity", "unit", "confidence", "area"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
};

let client: OpenAI | null = null;
function getClient(): OpenAI {
  client ??= new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    // One attempt that finishes before Vercel's 60s limit (SDK retries would overrun it)
    timeout: 55000,
    maxRetries: 0,
  });
  return client;
}

/** Cleans up the model's list: drops bad rows, merges repeats, caps the length. */
function cleanItems(raw: unknown): ScannedItem[] {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { items?: unknown }).items)) {
    return [];
  }
  const merged = new Map<string, ScannedItem>();
  for (const entry of (raw as { items: unknown[] }).items) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    // Keeps the model's capitalization for brands; the merge key below is case-insensitive
    const name = typeof e.name === "string" ? e.name.trim().replace(/\s+/g, " ") : "";
    if (!name) continue;
    const qty = typeof e.quantity === "number" && Number.isFinite(e.quantity) && e.quantity > 0
      ? Math.round(e.quantity * 100) / 100
      : 1;
    const unit = typeof e.unit === "string" ? normalizeUnit(e.unit) : "ct";
    const confidence = e.confidence === "guess" ? "guess" : "sure";
    const category: PantryCategory = AREAS.includes(e.area as PantryCategory)
      ? (e.area as PantryCategory)
      : inferCategory(name.toLowerCase());

    const key = `${name.toLowerCase()}|${unit}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.round((existing.quantity + qty) * 100) / 100;
      if (confidence === "guess") existing.confidence = "guess";
    } else {
      // The AI picks each item's kitchen tab; the user can change it on the review screen
      merged.set(key, { name, quantity: qty, unit, category, confidence });
    }
  }
  return [...merged.values()].slice(0, MAX_ITEMS);
}

/**
 * Sends one photo to the vision model and returns the ingredients it found.
 * Throws if the model call fails or returns something unreadable.
 */
export async function analyzeKitchenPhoto(params: {
  imageBase64: string;
  imageType: ScanImageType;
  model?: string;
}): Promise<ScannedItem[]> {
  const completion = await getClient().chat.completions.create({
    model: params.model ?? SCAN_MODEL,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buildPrompt() },
          {
            type: "image_url",
            // "high" lets the model read small print on labels and spice jars
            image_url: { url: `data:${params.imageType};base64,${params.imageBase64}`, detail: "high" },
          },
        ],
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "kitchen_scan", strict: true, schema: RESPONSE_SCHEMA },
    },
    reasoning_effort: "low",
    // Includes the model's hidden reasoning, so leave room beyond the list itself
    max_completion_tokens: 6000,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("No response from vision model");
  return cleanItems(JSON.parse(content));
}
