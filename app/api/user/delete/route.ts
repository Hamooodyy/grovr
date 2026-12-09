import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { getProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

/**
 * DELETE /api/user/delete
 * Deletes the user's profile data and their Clerk account.
 */
export async function DELETE() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  // Delete profile and all cascading data (preferences, pantry, recipes, shopping list, feedback)
  const profile = await getProfile(userId);

  if (profile) {
    await db.delete(userProfiles).where(eq(userProfiles.id, profile.id));
  }

  // Delete the Clerk user account
  const clerk = await clerkClient();
  await clerk.users.deleteUser(userId);

  return NextResponse.json({ success: true });
}
