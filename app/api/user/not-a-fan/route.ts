import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { userFoodPreferences } from "@/lib/db/schema";
import { NOT_A_FAN } from "@/lib/recipe-context";

/**
 * "Not a fan of": foods a user would rather skip, saved from a thumbs-down
 * ("Didn't like an ingredient") or added in Profile. A soft preference: recipes
 * avoid them unless the user asks, unlike the hard "don't eat" list.
 * Stored in user_food_preferences with type "avoid".
 */

const MAX_NAME = 60;
const MAX_PER_REQUEST = 10;
const MAX_TOTAL = 100;

const cleanName = (v: unknown) =>
  typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, MAX_NAME).toLowerCase() : "";

/**
 * POST /api/user/not-a-fan
 * Body: { names: string[] } — adds them, skipping ones already saved.
 * Returns: { added: string[] }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const profile = await getProfile(user.userId);
  if (!profile) return profileNotFound().response;

  let names: string[];
  try {
    const body = await request.json();
    names = Array.isArray(body.names) ? body.names.map(cleanName).filter(Boolean).slice(0, MAX_PER_REQUEST) : [];
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (names.length === 0) return NextResponse.json({ error: "names is required" }, { status: 400 });

  const existing = await db
    .select({ preference: userFoodPreferences.preference })
    .from(userFoodPreferences)
    .where(and(eq(userFoodPreferences.userId, profile.id), eq(userFoodPreferences.type, NOT_A_FAN)));
  const have = new Set(existing.map((p) => p.preference.toLowerCase()));
  const added = [...new Set(names)].filter((n) => !have.has(n)).slice(0, Math.max(0, MAX_TOTAL - have.size));

  if (added.length > 0) {
    await db
      .insert(userFoodPreferences)
      .values(added.map((preference) => ({ userId: profile.id, preference, type: NOT_A_FAN })));
  }
  return NextResponse.json({ added });
}

/**
 * DELETE /api/user/not-a-fan
 * Body: { name: string }
 */
export async function DELETE(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const profile = await getProfile(user.userId);
  if (!profile) return profileNotFound().response;

  let name: string;
  try {
    name = cleanName((await request.json()).name);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!name) return NextResponse.json({ error: "name is required" }, { status: 400 });

  await db
    .delete(userFoodPreferences)
    .where(
      and(
        eq(userFoodPreferences.userId, profile.id),
        eq(userFoodPreferences.type, NOT_A_FAN),
        eq(userFoodPreferences.preference, name)
      )
    );
  return NextResponse.json({ success: true });
}
