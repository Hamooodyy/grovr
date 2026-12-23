import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelInvite, sendInvite } from "@/lib/households";
import { householdErrorResponse, requireCaller } from "@/lib/household-route";
import { id, readBody } from "@/lib/validate";

/**
 * POST /api/household/invites — invite by email. Body: { email }
 * Answers the same whether or not the email has a Grovr account (never reveals who uses Grovr).
 * Errors: 400 own_email | already_member, 409 household_full, 429 too_many_invites
 */
export async function POST(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ email: z.string().trim().max(254).email("Check the email address.") }));
  if ("response" in parsed) {
    return NextResponse.json({ error: "Check the email address.", code: "invalid_email" }, { status: 400 });
  }
  try {
    await sendInvite(caller.profile, parsed.data.email, caller.emails);
    return NextResponse.json({ success: true, email: parsed.data.email.trim().toLowerCase() });
  } catch (err) {
    return householdErrorResponse(err);
  }
}

/** DELETE /api/household/invites — cancel an invite you sent. Body: { id } */
export async function DELETE(request: Request) {
  const caller = await requireCaller();
  if ("response" in caller) return caller.response;
  const parsed = await readBody(request, z.object({ id }));
  if ("response" in parsed) return parsed.response;
  try {
    await cancelInvite(caller.profile, parsed.data.id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return householdErrorResponse(err);
  }
}
