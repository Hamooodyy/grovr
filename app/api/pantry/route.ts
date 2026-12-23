import { NextResponse } from "next/server";
import { requireHousehold } from "@/lib/households";
import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { isPantryCategory, serializeItems, upsertPantryItem } from "@/lib/pantry-upsert";
import { isFood, notFoodResponse } from "@/lib/food-check";
import { addDays, computeStatus, inferCategory } from "@/lib/freshness";
import { estimateShelfLife } from "@/lib/shelf-life";
import { z } from "zod";
import { amount, id, itemName, kitchenArea, readBody, unit } from "@/lib/validate";

const AddBody = z.object({
  name: itemName,
  quantity: amount,
  unit: unit.nullish(),
  category: kitchenArea.optional(),
});

const EditBody = z.object({
  id,
  quantity: amount.optional(),
  unit: unit.nullish(),
  category: kitchenArea.optional(),
  stillGood: z.literal(true).optional(),
});

const RemoveBody = z.object({
  id,
  reason: z.enum(["used", "expired", "tossed"]).optional(),
});

/**
 * GET /api/pantry
 * Returns all pantry items for the authenticated user with computed freshness status.
 */
export async function GET() {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;


  const items = await db
    .select()
    .from(pantryItems)
    .where(eq(pantryItems.householdId, householdId));

  // Clean up any items with null/zero quantity (legacy data)
  const nullQtyIds = items
    .filter((i) => i.quantity == null || i.quantity <= 0)
    .map((i) => i.id);
  if (nullQtyIds.length > 0) {
    await Promise.all(
      nullQtyIds.map((id) =>
        db.delete(pantryItems).where(and(eq(pantryItems.id, id), eq(pantryItems.householdId, householdId)))
      )
    );
  }

  const valid = items.filter((i) => i.quantity != null && i.quantity > 0);
  return NextResponse.json({ items: await serializeItems(valid) });
}

/**
 * POST /api/pantry
 * Adds a new pantry item.
 * Body: { name: string, category?: PantryCategory, quantity?: number, unit?: string }
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { profile, householdId } = ctx;

  const parsed = await readBody(request, AddBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;
  const name = body.name;

  if (!(await isFood(name))) return notFoodResponse();


  const result = await upsertPantryItem({ profileId: profile.id, householdId }, {
    name,
    quantity: body.quantity,
    unit: body.unit ?? null,
    category: body.category,
  });

  if (result.merged) {
    return NextResponse.json({ item: (await serializeItems([result.item]))[0], merged: true });
  }
  return NextResponse.json({
    item: (await serializeItems([result.item]))[0],
    duplicate: result.duplicate,
    existingUnit: result.existingUnit,
  });
}

/**
 * PATCH /api/pantry
 * Updates a pantry item (quantity, unit, category).
 * Body: { id: number, quantity?: number, unit?: string, category?: string, stillGood?: true }
 * - A new category recalculates its "use by" date from when it was added.
 * - stillGood: they checked and it's fine, so it gets half its shelf life again from today (at least 2 days).
 * Returns: { success: true, item }  (the saved item, with its freshness)
 */
export async function PATCH(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;

  const parsed = await readBody(request, EditBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;
  const itemId = body.id;


  const updates: Record<string, unknown> = {};
  if (body.quantity !== undefined) updates.quantity = body.quantity;
  if (body.unit !== undefined) updates.unit = body.unit;
  if (body.category !== undefined) updates.category = body.category;

  // The expiry depends on the item's shelf life, so changing its area or confirming it's still good
  // needs the stored row
  const newCategory = body.category ?? null;
  if (newCategory || body.stillGood === true) {
    const [item] = await db
      .select()
      .from(pantryItems)
      .where(and(eq(pantryItems.id, itemId), eq(pantryItems.householdId, householdId)));
    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404 });

    const category = newCategory ?? (isPantryCategory(item.category) ? item.category : inferCategory(item.canonicalName));
    const days = await estimateShelfLife(item.canonicalName, category);
    const expiry =
      body.stillGood === true
        ? addDays(new Date(), Math.max(2, Math.ceil(days / 2)))
        : newCategory !== item.category
          ? addDays(item.addedAt, days)
          : null;
    if (expiry) {
      updates.estimatedExpiry = expiry;
      updates.status = computeStatus(expiry);
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  const [updated] = await db
    .update(pantryItems)
    .set(updates)
    .where(
      and(eq(pantryItems.id, itemId), eq(pantryItems.householdId, householdId))
    )
    .returning();

  // The saved item, so the app shows its new "use by" date and status without guessing
  return NextResponse.json({ success: true, item: updated ? (await serializeItems([updated]))[0] : null });
}

/**
 * DELETE /api/pantry
 * Removes a pantry item by ID.
 * Body: { id: number, reason?: "used" | "expired" | "tossed" }
 */
export async function DELETE(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;

  const parsed = await readBody(request, RemoveBody);
  if ("response" in parsed) return parsed.response;
  const itemId = parsed.data.id;


  // TODO: log removal reason (parsed.data.reason) for future analytics
  await db
    .delete(pantryItems)
    .where(
      and(eq(pantryItems.id, itemId), eq(pantryItems.householdId, householdId))
    );

  return NextResponse.json({ success: true });
}
