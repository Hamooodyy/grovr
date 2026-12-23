import { NextResponse } from "next/server";
import { z } from "zod";
import { removeMember } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";
import { id, readBody } from "@/lib/validate";

/** POST /api/household/members/remove — owner only. Body: { profileId }. They leave with a copy. */
export async function POST(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ profileId: id }));
  if ("response" in parsed) return parsed.response;
  try {
    await removeMember(caller.profile, parsed.data.profileId);
    return NextResponse.json({ success: true });
  } catch (err) {
    return householdErrorResponse(err);
  }
}
