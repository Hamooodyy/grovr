import { NextResponse } from "next/server";
import { householdView } from "@/lib/households";
import { requireCaller } from "@/lib/household-route";

/**
 * GET /api/household
 * Everything the household screens need: members (with names and emails), pending invites sent
 * from this household, invites to me (and cancelled ones, once), and a one-time notice.
 */
export async function GET() {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  return NextResponse.json(await householdView(caller.profile, caller.emails));
}
