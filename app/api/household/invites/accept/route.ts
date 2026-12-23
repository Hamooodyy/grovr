import { NextResponse } from "next/server";
import { z } from "zod";
import { acceptInvite } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";
import { id, readBody } from "@/lib/validate";

/**
 * POST /api/household/invites/accept — join. Body: { id, kitchen: "combine" | "theirs" }
 * "theirs" removes my own kitchen items. Errors: 409 in_shared_household | household_full, 410 invite_cancelled
 */
export async function POST(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ id, kitchen: z.enum(["combine", "theirs"]) }));
  if ("response" in parsed) return parsed.response;
  try {
    await acceptInvite(caller.profile, parsed.data.id, caller.emails, parsed.data.kitchen);
    return NextResponse.json({ success: true });
  } catch (err) {
    return householdErrorResponse(err);
  }
}
