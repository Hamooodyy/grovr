import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { isPantryCategory, serializeItem, upsertPantryItem } from "@/lib/pantry-upsert";
import { isFood, notFoodResponse } from "@/lib/food-check";

/**
 * GET /api/pantry
 * Returns all pantry items for the authenticated user with computed freshness status.
 */
export async function GET() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getProfile(userId);
  if (!profile) {
    return NextResponse.json({ items: [] });
  }

  const items = await db
    .select()
    .from(pantryItems)
    .where(eq(pantryItems.userId, profile.id));

  // Clean up any items with null/zero quantity (legacy data)
  const nullQtyIds = items
    .filter((i) => i.quantity == null || i.quantity <= 0)
    .map((i) => i.id);
  if (nullQtyIds.length > 0) {
    await Promise.all(
      nullQtyIds.map((id) =>
        db.delete(pantryItems).where(and(eq(pantryItems.id, id), eq(pantryItems.userId, profile.id)))
      )
    );
  }

  const valid = items.filter((i) => i.quantity != null && i.quantity > 0);
  return NextResponse.json({ items: valid.map(serializeItem) });
}

/**
 * POST /api/pantry
 * Adds a new pantry item.
 * Body: { name: string, category?: PantryCategory, quantity?: number, unit?: string }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  const name: string = body.name?.trim();
  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  if (body.quantity == null || typeof body.quantity !== "number" || body.quantity <= 0) {
    return NextResponse.json({ error: "Quantity is required" }, { status: 400 });
  }

  if (!(await isFood(name))) return notFoodResponse();

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const result = await upsertPantryItem(profile.id, {
    name,
    quantity: body.quantity,
    unit: typeof body.unit === "string" ? body.unit : null,
    category: isPantryCategory(body.category) ? body.category : undefined,
  });

  if (result.merged) {
    return NextResponse.json({ item: serializeItem(result.item), merged: true });
  }
  return NextResponse.json({
    item: serializeItem(result.item),
    duplicate: result.duplicate,
    existingUnit: result.existingUnit,
  });
}

/**
 * PATCH /api/pantry
 * Updates a pantry item (quantity, unit, category).
 * Body: { id: number, quantity?: number, unit?: string, category?: string }
 */
export async function PATCH(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  const itemId: number = body.id;
  if (!itemId) {
    return NextResponse.json({ error: "Item ID is required" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const updates: Record<string, unknown> = {};
  if (body.quantity !== undefined) updates.quantity = body.quantity;
  if (body.unit !== undefined) updates.unit = body.unit;
  if (body.category !== undefined) updates.category = body.category;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 });
  }

  await db
    .update(pantryItems)
    .set(updates)
    .where(
      and(eq(pantryItems.id, itemId), eq(pantryItems.userId, profile.id))
    );

  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/pantry
 * Removes a pantry item by ID.
 * Body: { id: number, reason?: "used" | "expired" }
 */
export async function DELETE(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  const itemId: number = body.id;
  if (!itemId) {
    return NextResponse.json({ error: "Item ID is required" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  // TODO: log removal reason (body.reason) for future analytics
  await db
    .delete(pantryItems)
    .where(
      and(eq(pantryItems.id, itemId), eq(pantryItems.userId, profile.id))
    );

  return NextResponse.json({ success: true });
}
