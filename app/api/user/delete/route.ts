import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { getProfile, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { prepareAccountDeletion } from "@/lib/households";

/**
 * DELETE /api/user/delete
 * Deletes the user's account and their own data, and their Clerk account. Data shared with a
 * household stays with the household (see prepareAccountDeletion).
 */
export async function DELETE() {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const { userId } = user;

  const profile = await getProfile(userId);

  if (profile) {
    // Shared data outlives the account: with others in the household, ownership and everything
    // this person added pass to the longest-standing member first. Alone, the household goes too.
    await prepareAccountDeletion(profile);
    await db.delete(userProfiles).where(eq(userProfiles.id, profile.id));
  }

  // Delete the Clerk user account
  const clerk = await clerkClient();
  await clerk.users.deleteUser(userId);

  return NextResponse.json({ success: true });
}
