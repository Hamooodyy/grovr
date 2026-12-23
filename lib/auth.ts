/**
 * Who is calling an API route: the signed-in Clerk user and their Grovr profile.
 *
 * Usage in a route:
 *   const user = await requireUser();
 *   if ("response" in user) return user.response;
 *   const profile = await getProfile(user.userId);
 *   if (!profile) return profileNotFound().response;
 */

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { ensureHousehold } from "@/lib/households";

export type Profile = typeof userProfiles.$inferSelect;

type Failure = { response: NextResponse };

const unauthorized = (): Failure => ({
  response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
});

/** The signed-in user's Clerk id, or a 401 response to return. */
export async function requireUser(): Promise<{ userId: string } | Failure> {
  const { userId } = await auth();
  return userId ? { userId } : unauthorized();
}

/** The Grovr profile for a Clerk user, or null if they haven't got one yet. */
export async function getProfile(clerkUserId: string): Promise<Profile | null> {
  const rows = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.clerkUserId, clerkUserId))
    .limit(1);
  return rows[0] ?? null;
}

/** A 404 response for a signed-in user who has no profile yet. */
export function profileNotFound(): Failure {
  return { response: NextResponse.json({ error: "Profile not found" }, { status: 404 }) };
}

/**
 * The user's profile, creating an empty one on first visit.
 * Safe if two requests arrive at once: the second finds the row the first created.
 */
export async function getOrCreateProfile(clerkUserId: string): Promise<Profile> {
  const existing = await getProfile(clerkUserId);
  if (existing) return existing;
  const inserted = await db
    .insert(userProfiles)
    .values({ clerkUserId })
    .onConflictDoNothing()
    .returning();
  const profile = inserted[0] ?? (await getProfile(clerkUserId))!;
  // A new account starts in a household of one
  await ensureHousehold(profile.id);
  return profile;
}
