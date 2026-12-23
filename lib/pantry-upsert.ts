/**
 * Shared "add to pantry" logic used by POST /api/pantry (one item)
 * and POST /api/pantry/bulk (confirmed photo-scan results).
 *
 * Items belong to the household: a match is looked up in the household's kitchen.
 *
 * Rules:
 * - Same name AND same unit as an existing item → merge quantities
 * - Same name, different unit → insert a new row, flagged as a duplicate
 * - Otherwise → insert a new row, with a "use by" date from its estimated shelf life (lib/shelf-life.ts)
 */

import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { addDays, computeStatus, getItemFreshness, inferCategory } from "@/lib/freshness";
import { estimateShelfLife, estimateShelfLives, shelfLifeKey } from "@/lib/shelf-life";
import { normalizeUnit } from "@/lib/units";
import type { PantryCategory } from "@/lib/types";

export const VALID_CATEGORIES: PantryCategory[] = ["fridge", "spice", "pantry"];

export function isPantryCategory(value: unknown): value is PantryCategory {
  return typeof value === "string" && (VALID_CATEGORIES as string[]).includes(value);
}

type PantryRow = typeof pantryItems.$inferSelect;

/** Shape returned to the app, with freshness computed from current rules. */
export function serializeItem(item: PantryRow) {
  const category = isPantryCategory(item.category)
    ? item.category
    : inferCategory(item.canonicalName);
  const { estimatedExpiry, status } = getItemFreshness({ ...item, category });
  return {
    id: item.id,
    name: item.name,
    canonicalName: item.canonicalName,
    category,
    quantity: item.quantity,
    unit: item.unit,
    addedAt: item.addedAt,
    estimatedExpiry,
    status,
  };
}

/**
 * Items as the app sees them, plus `belongsIn: "fridge"` for anything outside the fridge that has to
 * be kept cold (ribeye in the pantry), so the app can flag it. Harmless cases (rice in the fridge)
 * aren't flagged. Uses the cached AI answers; nothing is flagged when the AI can't answer.
 */
export async function serializeItems(rows: PantryRow[]) {
  const areaOf = (r: PantryRow): PantryCategory => (isPantryCategory(r.category) ? r.category : inferCategory(r.canonicalName));
  const outside = rows.filter((r) => areaOf(r) !== "fridge");
  const lives =
    outside.length > 0
      ? await estimateShelfLives(outside.map((r) => ({ name: r.canonicalName, category: areaOf(r) })))
      : new Map();
  return rows.map((r) => {
    const area = areaOf(r);
    const needsFridge = area !== "fridge" && lives.get(shelfLifeKey(r.canonicalName, area))?.needsFridge === true;
    return { ...serializeItem(r), belongsIn: needsFridge ? ("fridge" as const) : null };
  });
}

export interface PantryItemInput {
  name: string; // already trimmed, non-empty
  quantity: number; // > 0
  unit: string | null;
  category?: PantryCategory;
  /**
   * The item's age is unknown (e.g. the kitchen scanned during onboarding), so a perishable one
   * starts halfway through its shelf life instead of counting as just bought.
   */
  startPartway?: boolean;
}

/** Perishables are items that keep this many days or fewer; only they start partway */
const PERISHABLE_DAYS = 60;

/** When a new item should be used by, from its estimated shelf life. */
export function expiryFor(addedAt: Date, shelfLifeDays: number, startPartway = false): Date {
  if (startPartway && shelfLifeDays <= PERISHABLE_DAYS) return addDays(addedAt, Math.ceil(shelfLifeDays / 2));
  return addDays(addedAt, shelfLifeDays);
}

export interface UpsertResult {
  item: PantryRow;
  merged: boolean;
  duplicate: boolean;
  existingUnit: string | null;
}

/** Who is adding: the person (user_id) and the household the item belongs to */
export interface ItemOwner {
  profileId: number;
  householdId: number;
}

export async function upsertPantryItem(
  owner: ItemOwner,
  input: PantryItemInput
): Promise<UpsertResult> {
  const canonicalName = input.name.toLowerCase().replace(/\s+/g, " ");
  const category: PantryCategory = input.category ?? inferCategory(canonicalName);
  const newUnit = input.unit ? normalizeUnit(input.unit) : null;

  const existingRows = await db
    .select()
    .from(pantryItems)
    .where(
      and(
        eq(pantryItems.householdId, owner.householdId),
        eq(pantryItems.canonicalName, canonicalName)
      )
    );

  const sameUnit =
    existingRows.find((r) => (r.unit ? normalizeUnit(r.unit) : null) === newUnit) ?? null;

  // Same name AND same unit → merge quantities
  if (sameUnit) {
    const mergedQty = (sameUnit.quantity ?? 0) + input.quantity;
    await db
      .update(pantryItems)
      .set({ quantity: mergedQty, unit: newUnit ?? sameUnit.unit })
      .where(eq(pantryItems.id, sameUnit.id));
    return {
      item: { ...sameUnit, quantity: mergedQty },
      merged: true,
      duplicate: false,
      existingUnit: null,
    };
  }

  // Same name but different unit → insert but flag as duplicate
  const hasDifferentUnit = existingRows.length > 0;

  const addedAt = new Date();
  const estimatedExpiry = expiryFor(addedAt, await estimateShelfLife(canonicalName, category), input.startPartway);
  const inserted = await db
    .insert(pantryItems)
    .values({
      userId: owner.profileId,
      householdId: owner.householdId,
      name: input.name,
      canonicalName,
      category,
      quantity: input.quantity,
      unit: newUnit,
      addedAt,
      estimatedExpiry,
      status: computeStatus(estimatedExpiry),
    })
    .returning();

  return {
    item: inserted[0],
    merged: false,
    duplicate: hasDifferentUnit,
    existingUnit: hasDifferentUnit ? (existingRows[0].unit ?? null) : null,
  };
}
