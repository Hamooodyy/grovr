/**
 * Kitchen photo analysis: sends one photo of a fridge, pantry, or spice rack
 * to a vision model and returns the ingredients it can see.
 *
 * The photo is only held in memory for the request. It is never stored.
 */

import OpenAI from "openai";
import { normalizeUnit } from "@/lib/units";
import type { PantryCategory } from "@/lib/types";

/** Default vision model. To be compared against GPT-6.1 Sol on real photos before launch. */
export const SCAN_MODEL = "gpt-6-luna";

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
  confidence: "high" | "low";
}

const AREA_LABEL: Record<PantryCategory, string> = {
  fridge: "fridge",
  pantry: "pantry (shelves or cupboards of dry and shelf-stable goods)",
  spice: "spice rack or spice drawer",
};

function buildPrompt(area: PantryCategory): string {
  return `You are helping someone fill in a kitchen inventory app. This photo shows their ${AREA_LABEL[area]}.
List every food, drink, and cooking ingredient you can clearly see.

RULES:
- Only list items you can actually see. Do not guess what might be hidden behind other items or inside containers you can't identify.
- Skip anything that isn't food: appliances, dishes, empty containers, cleaning products, medicine, pet food.
- "name" must be a plain grocery item name in lowercase, as it would appear on a shopping list. Leave out brand names.
  GOOD: "whole milk", "cheddar cheese", "soy sauce", "ground cumin", "eggs", "red bell pepper"
  BAD: "Kirkland organic milk", "sauce", "jar", "assorted vegetables"
- Be as specific as the photo allows ("ground cinnamon", not "spice"). If you can only tell the general type, use the general name and set confidence to "low".
- List each distinct item once. Combine repeats: 3 apples is one entry with quantity 3.
- quantity and unit describe how much they have:
  - If the package size is readable on the label, use it (e.g. 16 oz, 1 gallon, 32 fl oz).
  - Otherwise count packages or pieces with "ct" (e.g. 2 ct for two jars of salsa, 6 ct for six eggs).
  - Use "dozen" only for a full closed egg carton, "bunch" for bunches of herbs or greens, "head" for lettuce, cabbage, or garlic.
  - Each spice jar is 1 ct unless its size is readable.
- confidence is "high" when the item is clearly identified, "low" when it is partly hidden, blurry, the label is unreadable, or you are unsure what it is.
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
          confidence: { type: "string", enum: ["high", "low"] },
        },
        required: ["name", "quantity", "unit", "confidence"],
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
function cleanItems(raw: unknown, area: PantryCategory): ScannedItem[] {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { items?: unknown }).items)) {
    return [];
  }
  const merged = new Map<string, ScannedItem>();
  for (const entry of (raw as { items: unknown[] }).items) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    const name = typeof e.name === "string" ? e.name.trim().toLowerCase().replace(/\s+/g, " ") : "";
    if (!name) continue;
    const qty = typeof e.quantity === "number" && Number.isFinite(e.quantity) && e.quantity > 0
      ? Math.round(e.quantity * 100) / 100
      : 1;
    const unit = typeof e.unit === "string" ? normalizeUnit(e.unit) : "ct";
    const confidence = e.confidence === "low" ? "low" : "high";

    const key = `${name}|${unit}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.round((existing.quantity + qty) * 100) / 100;
      if (confidence === "low") existing.confidence = "low";
    } else {
      // Items go in the area the user photographed; they can change it on the review screen
      merged.set(key, { name, quantity: qty, unit, category: area, confidence });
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
  area: PantryCategory;
  model?: string;
}): Promise<ScannedItem[]> {
  const completion = await getClient().chat.completions.create({
    model: params.model ?? SCAN_MODEL,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buildPrompt(params.area) },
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
  return cleanItems(JSON.parse(content), params.area);
}
