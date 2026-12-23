import { NextResponse } from "next/server";
import { leaveHousehold } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";

/**
 * POST /api/household/leave — leave with a copy of the household's kitchen, list, preferences and cookbook.
 * Errors: 409 owner_must_transfer (owner with others), 400 alone
 */
export async function POST() {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  try {
    await leaveHousehold(caller.profile);
    return NextResponse.json({ success: true });
  } catch (err) {
    return householdErrorResponse(err);
  }
}
