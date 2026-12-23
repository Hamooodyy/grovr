import { NextResponse } from "next/server";
import { getOrCreateProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { userProfiles, userFoodPreferences } from "@/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { readBody } from "@/lib/validate";
import { ensureHousehold } from "@/lib/households";

/** The preference types this route replaces as a set */
const REPLACED_TYPES = ["like", "dislike", "restriction"] as const;

// Choice values are short codes ("few_times", "3_4"); length caps rather than exact lists, so older app versions still save
const choice = z.string().max(30).nullable();
const OnboardingBody = z.object({
  householdType: choice.optional(),
  cookingFrequency: choice.optional(),
  cookingTimes: z.array(z.string().max(30)).max(10).optional(),
  servingSize: choice.optional(),
  onboardingDone: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  // Preferences go into every recipe prompt, so each is capped
  preferences: z
    .array(z.object({ preference: z.string().trim().min(1).max(200), type: z.string().max(20) }))
    .max(200)
    .optional(),
});

/**
 * GET /api/user/onboarding
 * Returns the user's profile and their household's food preferences (everyone's, combined).
 * Creates a profile row if none exists yet.
 */
export async function GET() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getOrCreateProfile(userId);
  const householdId = await ensureHousehold(profile.id);

  // The household's preferences: everyone's, combined, one of each
  const rows = await db
    .select()
    .from(userFoodPreferences)
    .where(eq(userFoodPreferences.householdId, householdId));
  const preferences = [...new Map(rows.map((p) => [`${p.type}:${p.preference.trim().toLowerCase()}`, p])).values()];

  return NextResponse.json({
    profile: {
      householdType: profile.householdType,
      cookingFrequency: profile.cookingFrequency,
      cookingTimes: profile.cookingTimes,
      servingSize: profile.servingSize,
      onboardingDone: profile.onboardingDone,
      notificationsEnabled: profile.notificationsEnabled,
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

  const parsed = await readBody(request, OnboardingBody);
  if ("response" in parsed) return parsed.response;
  const body = parsed.data;

  const profile = await getOrCreateProfile(userId);
  const householdId = await ensureHousehold(profile.id);

  // Update profile fields if provided (these answers stay personal)
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (body.householdType !== undefined) updates.householdType = body.householdType;
  if (body.cookingFrequency !== undefined) updates.cookingFrequency = body.cookingFrequency;
  if (body.cookingTimes !== undefined) updates.cookingTimes = body.cookingTimes;
  if (body.servingSize !== undefined) updates.servingSize = body.servingSize;
  if (body.onboardingDone !== undefined) updates.onboardingDone = body.onboardingDone;
  if (body.notificationsEnabled !== undefined) updates.notificationsEnabled = body.notificationsEnabled;

  await db
    .update(userProfiles)
    .set(updates)
    .where(eq(userProfiles.id, profile.id));

  // Replace the household's likes, dislikes and restrictions if provided (the app sends the whole combined list it showed). "Not a fan of" (type "avoid") has its own
  // route and is left alone here, so a Profile save from any app version can't wipe it.
  if (body.preferences !== undefined) {
    const replaced = body.preferences.filter((p) =>
      REPLACED_TYPES.includes(p.type as (typeof REPLACED_TYPES)[number])
    );
    const clearOld = db
      .delete(userFoodPreferences)
      .where(
        and(
          eq(userFoodPreferences.householdId, householdId),
          inArray(userFoodPreferences.type, [...REPLACED_TYPES])
        )
      );
    // Delete and insert as one all-or-nothing batch: if the insert failed after a separate delete,
    // the user would silently lose their restrictions and allergies, and recipes would stop filtering them
    if (replaced.length > 0) {
      await db.batch([
        clearOld,
        db.insert(userFoodPreferences).values(
          replaced.map((p) => ({
            userId: profile.id,
            householdId,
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
