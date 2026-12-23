/**
 * Households: the people who cook and shop together. Everyone is in exactly one; a new account
 * starts in a household of one, as its owner. (Phase 1: membership only. Data scoping, invites,
 * joining and leaving come with the households server work.)
 */

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { householdMembers, households } from "@/lib/db/schema";

/** The household this person is in, creating their own (as owner) if they have none. */
export async function ensureHousehold(profileId: number): Promise<number> {
  const [membership] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.profileId, profileId));
  if (membership) return membership.householdId;

  const [household] = await db.insert(households).values({ ownerProfileId: profileId }).returning({ id: households.id });
  const [joined] = await db
    .insert(householdMembers)
    .values({ householdId: household.id, profileId, role: "owner" })
    .onConflictDoNothing({ target: householdMembers.profileId })
    .returning({ householdId: householdMembers.householdId });
  if (joined) return joined.householdId;

  // Two first requests raced: the other one's household won. Drop the spare one.
  await db.delete(households).where(eq(households.id, household.id));
  const [winner] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.profileId, profileId));
  return winner.householdId;
}
