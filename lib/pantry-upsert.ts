/**
 * Shared "add to pantry" logic used by POST /api/pantry (one item)
 * and POST /api/pantry/bulk (confirmed photo-scan results).
 *
 * Rules:
 * - Same name AND same unit as an existing item → merge quantities
 * - Same name, different unit → insert a new row, flagged as a duplicate
 * - Otherwise → insert a new row
 */

import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { computeExpiry, computeStatus, getItemFreshness, inferCategory } from "@/lib/freshness";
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

export interface PantryItemInput {
  name: string; // already trimmed, non-empty
  quantity: number; // > 0
  unit: string | null;
  category?: PantryCategory;
}

export interface UpsertResult {
  item: PantryRow;
  merged: boolean;
  duplicate: boolean;
  existingUnit: string | null;
}

export async function upsertPantryItem(
  profileId: number,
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
        eq(pantryItems.userId, profileId),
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
  const estimatedExpiry = computeExpiry(addedAt, canonicalName, category);
  const inserted = await db
    .insert(pantryItems)
    .values({
      userId: profileId,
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
