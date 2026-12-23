import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import {
  isPantryCategory,
  serializeItems,
  upsertPantryItem,
  type PantryItemInput,
} from "@/lib/pantry-upsert";
import { notFoodResponse, splitFood } from "@/lib/food-check";
import { inferCategory } from "@/lib/freshness";
import { estimateShelfLives } from "@/lib/shelf-life";

const MAX_ITEMS = 60;

/** Validates one item from the request; returns null if it's unusable. */
function parseItem(raw: unknown): PantryItemInput | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = typeof r.name === "string" ? r.name.trim() : "";
  if (!name) return null;
  if (typeof r.quantity !== "number" || !Number.isFinite(r.quantity) || r.quantity <= 0) {
    return null;
  }
  return {
    name,
    quantity: r.quantity,
    unit: typeof r.unit === "string" && r.unit.trim() ? r.unit : null,
    category: isPantryCategory(r.category) ? r.category : undefined,
  };
}

/**
 * POST /api/pantry/bulk
 * Adds several confirmed items at once (e.g. after a kitchen photo scan).
 * Uses the same merge rules as POST /api/pantry.
 * Body: { items: Array<{ name: string, quantity: number, unit?: string, category?: PantryCategory }>,
 *         startPartway?: boolean }  (true for the onboarding scan: perishables start halfway through their shelf life)
 * Non-food items are skipped (listed in "skipped"); if every item is non-food: 422 { code: "not_food" }
 * Returns: { items, added, merged, skipped: string[] }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  let body: { items?: unknown; startPartway?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: "Items are required" }, { status: 400 });
  }
  if (body.items.length > MAX_ITEMS) {
    return NextResponse.json(
      { error: `You can add up to ${MAX_ITEMS} items at once` },
      { status: 400 }
    );
  }

  const parsed = body.items.map(parseItem);
  if (parsed.some((i) => i === null)) {
    return NextResponse.json(
      { error: "Every item needs a name and a quantity above 0" },
      { status: 400 }
    );
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  // Non-food items are skipped; if nothing is left, say so
  const { food, blocked } = await splitFood(parsed as PantryItemInput[]);
  if (food.length === 0) return notFoodResponse();

  // Estimate every new food's shelf life in one AI call up front; the upserts below then read the cache
  await estimateShelfLives(food.map((i) => ({ name: i.name, category: i.category ?? inferCategory(i.name.toLowerCase()) })));

  // A kitchen scanned during onboarding has items of unknown age: perishables start partway through
  const startPartway = body.startPartway === true;

  // One at a time, so two entries for the same item in this batch merge instead of duplicating
  const results = [];
  for (const input of food) {
    results.push(await upsertPantryItem(profile.id, { ...input, startPartway }));
  }

  // An item merged more than once in this batch appears once, with its final quantity
  const byId = new Map(results.map((r) => [r.item.id, r.item]));
  return NextResponse.json({
    items: await serializeItems([...byId.values()]),
    added: results.filter((r) => !r.merged).length,
    merged: results.filter((r) => r.merged).length,
    skipped: blocked,
  });
}
