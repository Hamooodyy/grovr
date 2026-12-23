import { NextResponse } from "next/server";
import { z } from "zod";
import { acceptPreview } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";
import { id, readBody } from "@/lib/validate";

/**
 * POST /api/household/invites/preview — counts for the accept sheet. Body: { id }
 * Returns: { myItems, theirItems, ownerFirstName, blockedBy } (blockedBy = whose shared household I'm in)
 */
export async function POST(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ id }));
  if ("response" in parsed) return parsed.response;
  try {
    return NextResponse.json(await acceptPreview(caller.profile, parsed.data.id, caller.emails));
  } catch (err) {
    return householdErrorResponse(err);
  }
}
