import { NextResponse } from "next/server";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { savedRecipes } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";


/**
 * GET /api/recipes/save
 * Returns all saved recipes for the user.
 */
export async function GET() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getProfile(userId);
  if (!profile) {
    return NextResponse.json({ recipes: [] });
  }

  const recipes = await db
    .select()
    .from(savedRecipes)
    .where(eq(savedRecipes.userId, profile.id));

  return NextResponse.json({
    recipes: recipes.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      cookTime: r.cookTime,
      difficulty: r.difficulty,
      servings: r.servings,
      ingredients: r.ingredients,
      instructions: r.instructions,
      createdAt: r.createdAt,
      cookedAt: r.cookedAt,
    })),
  });
}

/**
 * POST /api/recipes/save
 * Saves a recipe. Body: recipe fields, plus optional cooked: true to save it straight into "Cooked".
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  if (!body.title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  const inserted = await db
    .insert(savedRecipes)
    .values({
      userId: profile.id,
      title: body.title,
      description: body.description ?? null,
      cookTime: body.cookTime ?? null,
      difficulty: body.difficulty ?? null,
      servings: body.servings ?? null,
      ingredients: body.ingredients ?? [],
      instructions: body.instructions ?? [],
      cookedAt: body.cooked ? new Date() : null,
    })
    .returning();

  return NextResponse.json({ recipe: inserted[0] });
}

/**
 * PATCH /api/recipes/save
 * Marks a saved recipe as cooked. Body: { id: number }
 */
export async function PATCH(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  const recipeId: number = body.id;
  if (!recipeId) {
    return NextResponse.json({ error: "Recipe ID is required" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  await db
    .update(savedRecipes)
    .set({ cookedAt: new Date() })
    .where(
      and(eq(savedRecipes.id, recipeId), eq(savedRecipes.userId, profile.id))
    );

  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/recipes/save
 * Removes a saved recipe by ID.
 */
export async function DELETE(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();
  const recipeId: number = body.id;
  if (!recipeId) {
    return NextResponse.json({ error: "Recipe ID is required" }, { status: 400 });
  }

  const profile = await getProfile(userId);
  if (!profile) return profileNotFound().response;

  await db
    .delete(savedRecipes)
    .where(
      and(eq(savedRecipes.id, recipeId), eq(savedRecipes.userId, profile.id))
    );

  return NextResponse.json({ success: true });
}
