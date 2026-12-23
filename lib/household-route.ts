/**
 * Shared plumbing for the /api/household routes: who's calling (with their verified emails, from
 * Clerk, never from the request) and turning a broken household rule into a clear 4xx.
 */

import { NextResponse } from "next/server";
import { clerkClient } from "@clerk/nextjs/server";
import { getOrCreateProfile, requireUser, type Profile } from "@/lib/auth";
import { HouseholdError, syncIdentity } from "@/lib/households";

export interface Caller {
  profile: Profile;
  /** Verified emails, lowercased: an invite can only be seen or accepted by its email's owner */
  emails: string[];
}

export async function requireCaller(): Promise<Caller | { response: Response }> {
  const user = await requireUser();
  if ("response" in user) return user;
  const profile = await getOrCreateProfile(user.userId);
  const clerkUser = await (await clerkClient()).users.getUser(user.userId);
  const emails = clerkUser.emailAddresses
    .filter((e) => e.verification?.status === "verified")
    .map((e) => e.emailAddress.trim().toLowerCase());
  const primary = clerkUser.primaryEmailAddress?.emailAddress.trim().toLowerCase() ?? emails[0] ?? null;
  const name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim() || null;
  // Keep the name and email other members see up to date
  await syncIdentity(profile, { email: primary, name });
  return { profile: { ...profile, email: primary, displayName: name }, emails };
}

/** A broken household rule → its status + { error, code }; anything else → rethrown */
export function householdErrorResponse(err: unknown): Response {
  if (err instanceof HouseholdError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }
  throw err;
}
