import { NextResponse } from "next/server";
import { z } from "zod";
import { declineInvite } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";
import { id, readBody } from "@/lib/validate";

/** POST /api/household/invites/decline — Body: { id }. The inviter just sees the invite go away. */
export async function POST(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ id }));
  if ("response" in parsed) return parsed.response;
  try {
    await declineInvite(parsed.data.id, caller.emails);
    return NextResponse.json({ success: true });
  } catch (err) {
    return householdErrorResponse(err);
  }
}
