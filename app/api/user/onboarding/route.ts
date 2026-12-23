import { NextResponse } from "next/server";
import { getOrCreateProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { userProfiles, userFoodPreferences } from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";

/** The preference types this route replaces as a set */
const REPLACED_TYPES = ["like", "dislike", "restriction"] as const;

/**
 * GET /api/user/onboarding
 * Returns the user's profile and food preferences.
 * Creates a profile row if none exists yet.
 */
export async function GET() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getOrCreateProfile(userId);

  const preferences = await db
    .select()
    .from(userFoodPreferences)
    .where(eq(userFoodPreferences.userId, profile.id));

  return NextResponse.json({
    profile: {
      householdType: profile.householdType,
      cookingFrequency: profile.cookingFrequency,
      cookingTimes: profile.cookingTimes,
      servingSize: profile.servingSize,
      onboardingDone: profile.onboardingDone,
    },
    preferences: preferences.map((p) => ({
      preference: p.preference,
      type: p.type,
    })),
  });
}

/**
 * PUT /api/user/onboarding
 * Updates the user's onboarding data (partial updates supported).
 */
export async function PUT(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const body = await request.json();

  const profile = await getOrCreateProfile(userId);

  // Update profile fields if provided
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.householdType !== undefined) updates.householdType = body.householdType;
  if (body.cookingFrequency !== undefined) updates.cookingFrequency = body.cookingFrequency;
  if (body.cookingTimes !== undefined) updates.cookingTimes = body.cookingTimes;
  if (body.servingSize !== undefined) updates.servingSize = body.servingSize;
  if (body.onboardingDone !== undefined) updates.onboardingDone = body.onboardingDone;

  await db
    .update(userProfiles)
    .set(updates)
    .where(eq(userProfiles.id, profile.id));

  // Replace likes, dislikes and restrictions if provided. "Not a fan of" (type "avoid") has its own
  // route and is left alone here, so a Profile save from any app version can't wipe it.
  if (body.preferences !== undefined && Array.isArray(body.preferences)) {
    const replaced = body.preferences.filter(
      (p: { preference?: unknown; type?: unknown }) =>
        typeof p?.preference === "string" && REPLACED_TYPES.includes(p.type as (typeof REPLACED_TYPES)[number])
    );
    const clearOld = db
      .delete(userFoodPreferences)
      .where(
        and(
          eq(userFoodPreferences.userId, profile.id),
          inArray(userFoodPreferences.type, [...REPLACED_TYPES])
        )
      );
    // Delete and insert as one all-or-nothing batch: if the insert failed after a separate delete,
    // the user would silently lose their restrictions and allergies, and recipes would stop filtering them
    if (replaced.length > 0) {
      await db.batch([
        clearOld,
        db.insert(userFoodPreferences).values(
          replaced.map((p: { preference: string; type: string }) => ({
            userId: profile.id,
            preference: p.preference,
            type: p.type,
          }))
        ),
      ]);
    } else {
      await clearOld;
    }
  }

  return NextResponse.json({ success: true });
}
