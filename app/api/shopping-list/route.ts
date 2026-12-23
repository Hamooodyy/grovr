import { NextResponse } from "next/server";
import { requireHousehold } from "@/lib/households";
import { db } from "@/lib/db";
import { shoppingListItems } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { notFoodResponse, splitFood } from "@/lib/food-check";
import { z } from "zod";
import { id, itemName, readBody, recipeAmount, recipeTitle } from "@/lib/validate";

const ListItem = z.object({
  name: itemName,
  quantity: recipeAmount.nullish(),
  unit: z.string().max(20).nullish(),
  recipeTitle: recipeTitle.nullish(),
});


/**
 * GET /api/shopping-list
 * Returns all shopping list items for the user.
 */
export async function GET() {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;


  const items = await db
    .select()
    .from(shoppingListItems)
    .where(eq(shoppingListItems.householdId, householdId));

  return NextResponse.json({ items });
}

/**
 * POST /api/shopping-list
 * Adds items to the shopping list.
 * Body: { items: Array<{ name, quantity?, unit?, recipeTitle? }> }
 *   or: { name, quantity?, unit?, recipeTitle? } for a single item
 * Non-food items are skipped (listed in "skipped"); if every item is non-food: 422 { code: "not_food" }
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { profile, householdId } = ctx;


  // { items: [...] }, or a single item as the whole body (older app versions)
  const parsed = await readBody(request, z.union([z.object({ items: z.array(ListItem).min(1).max(60) }), ListItem]));
  if ("response" in parsed) return parsed.response;
  const itemsToAdd = "items" in parsed.data ? parsed.data.items : [parsed.data];

  // Non-food items are skipped; if nothing is left, say so
  const { food, blocked } = await splitFood(itemsToAdd);
  if (food.length === 0) return notFoodResponse();

  const inserted = await db
    .insert(shoppingListItems)
    .values(
      food.map((item) => ({
        userId: profile.id,
        householdId,
        addedByProfileId: profile.id,
        name: item.name,
        quantity: item.quantity ?? null,
        unit: item.unit ?? null,
        recipeTitle: item.recipeTitle ?? null,
      }))
    )
    .returning();

  return NextResponse.json({ items: inserted, skipped: blocked });
}

/**
 * PATCH /api/shopping-list
 * Toggles checked state of an item.
 * Body: { id: number, checked: boolean }
 */
export async function PATCH(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;


  const parsed = await readBody(request, z.object({ id, checked: z.boolean() }));
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  await db
    .update(shoppingListItems)
    .set({ checked: body.checked })
    .where(
      and(eq(shoppingListItems.id, body.id), eq(shoppingListItems.householdId, householdId))
    );

  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/shopping-list
 * Removes an item or all checked items.
 * Body: { id: number } or { clearChecked: true }
 */
export async function DELETE(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;


  const parsed = await readBody(request, z.object({ id: id.optional(), clearChecked: z.boolean().optional() }));
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  if (body.clearChecked) {
    await db
      .delete(shoppingListItems)
      .where(
        and(
          eq(shoppingListItems.householdId, householdId),
          eq(shoppingListItems.checked, true)
        )
      );
  } else if (body.id) {
    await db
      .delete(shoppingListItems)
      .where(
        and(eq(shoppingListItems.id, body.id), eq(shoppingListItems.householdId, householdId))
      );
  } else {
    return NextResponse.json({ error: "id or clearChecked required" }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
