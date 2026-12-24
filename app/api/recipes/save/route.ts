import { NextResponse } from "next/server";
import { firstName, requireHousehold } from "@/lib/households";
import { db } from "@/lib/db";
import { householdMembers, savedRecipes, userProfiles } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { id, readBody, recipeIngredient, recipeTitle } from "@/lib/validate";
import { dietWarnings } from "@/lib/recipe-import";

const SaveBody = z.object({
  title: recipeTitle,
  description: z.string().max(1000).nullish(),
  cookTime: z.string().max(40).nullish(),
  difficulty: z.string().max(20).nullish(),
  servings: z.coerce.number().int().min(1).max(100).nullish(), // AI recipes sometimes send "4"
  ingredients: z.array(recipeIngredient).max(60).optional(),
  instructions: z.array(z.string().max(2000)).max(40).optional(),
  cooked: z.boolean().optional(),
  // Imported recipes: where it came from (none for photos and pasted text), and that it was imported,
  // so the household's diet warnings are worked out and kept with it
  imported: z.boolean().optional(),
  sourceUrl: z.url({ protocol: /^https?$/ }).max(2000).nullish(),
  sourceName: z.string().trim().max(120).nullish(),
});

const IdBody = z.object({ id });


/**
 * GET /api/recipes/save
 * Returns all saved recipes for the user.
 */
export async function GET() {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { profile, householdId } = ctx;

  const [recipes, members] = await Promise.all([
    db.select().from(savedRecipes).where(eq(savedRecipes.householdId, householdId)),
    db
      .select({ id: userProfiles.id, name: userProfiles.displayName, email: userProfiles.email })
      .from(householdMembers)
      .innerJoin(userProfiles, eq(userProfiles.id, householdMembers.profileId))
      .where(eq(householdMembers.householdId, householdId)),
  ]);

  // "Imported by Sam": only worth saying when more than one person shares the cookbook
  const names = new Map(members.map((m) => [m.id, firstName(m.name, m.email)]));
  const importedBy = (r: (typeof recipes)[number]) => {
    if (!r.imported || members.length < 2) return null;
    return { name: names.get(r.userId) ?? "Someone", you: r.userId === profile.id };
  };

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
      sourceUrl: r.sourceUrl,
      sourceName: r.sourceName,
      dietWarnings: r.dietWarnings,
      importedBy: importedBy(r),
    })),
  });
}

/**
 * POST /api/recipes/save
 * Saves a recipe. Body: recipe fields, plus optional cooked: true to save it straight into "Cooked".
 */
export async function POST(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { profile, householdId } = ctx;

  const parsed = await readBody(request, SaveBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  // Worked out here from the recipe as saved (after any edits on the review screen), not trusted from the app
  const warnings = body.imported ? await dietWarnings(profile.id, (body.ingredients ?? []).map((i) => ({ name: i.name }))) : [];

  const inserted = await db
    .insert(savedRecipes)
    .values({
      userId: profile.id,
      householdId,
      title: body.title,
      description: body.description ?? null,
      cookTime: body.cookTime ?? null,
      difficulty: body.difficulty ?? null,
      servings: body.servings ?? null,
      ingredients: body.ingredients ?? [],
      instructions: body.instructions ?? [],
      cookedAt: body.cooked === true ? new Date() : null,
      sourceUrl: body.imported ? (body.sourceUrl ?? null) : null,
      sourceName: body.imported ? (body.sourceName ?? null) : null,
      dietWarnings: warnings.length > 0 ? warnings : null,
      imported: body.imported === true,
    })
    .returning();

  return NextResponse.json({ recipe: inserted[0] });
}

/**
 * PATCH /api/recipes/save
 * Marks a saved recipe as cooked. Body: { id: number }
 */
export async function PATCH(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;

  const parsed = await readBody(request, IdBody);
  if ("response" in parsed) return parsed.response;
  const recipeId = parsed.data.id;


  await db
    .update(savedRecipes)
    .set({ cookedAt: new Date() })
    .where(
      and(eq(savedRecipes.id, recipeId), eq(savedRecipes.householdId, householdId))
    );

  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/recipes/save
 * Removes a saved recipe by ID.
 */
export async function DELETE(request: Request) {
  const ctx = await requireHousehold();
  if ("response" in ctx) return ctx.response;
  const { householdId } = ctx;

  const parsed = await readBody(request, IdBody);
  if ("response" in parsed) return parsed.response;
  const recipeId = parsed.data.id;


  await db
    .delete(savedRecipes)
    .where(
      and(eq(savedRecipes.id, recipeId), eq(savedRecipes.householdId, householdId))
    );

  return NextResponse.json({ success: true });
}
