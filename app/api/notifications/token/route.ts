import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getProfile, profileNotFound, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { pushTokens } from "@/lib/db/schema";
import { isExpoPushToken } from "@/lib/push";
import { readBody } from "@/lib/validate";

const TokenBody = z.object({
  token: z.string().max(250).refine(isExpoPushToken, "Not an Expo push token"),
  platform: z.enum(["ios", "android"]).optional(),
});

/**
 * POST /api/notifications/token
 * Registers this phone for the daily notification. A token belongs to one user: if the phone was
 * signed in to another account before, it moves to this one.
 * Body: { token: "ExponentPushToken[...]", platform?: "ios" | "android" }
 */
export async function POST(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const profile = await getProfile(user.userId);
  if (!profile) return profileNotFound().response;

  const parsed = await readBody(request, TokenBody);
  if ("response" in parsed) return parsed.response;
  const { token, platform } = parsed.data;

  await db
    .insert(pushTokens)
    .values({ userId: profile.id, token, platform: platform ?? null })
    .onConflictDoUpdate({
      target: pushTokens.token,
      set: { userId: profile.id, platform: platform ?? null, updatedAt: new Date() },
    });
  return NextResponse.json({ success: true });
}

/**
 * DELETE /api/notifications/token
 * Unregisters this phone (on sign-out). Only removes the caller's own token.
 * Body: { token: "ExponentPushToken[...]" }
 */
export async function DELETE(request: Request) {
  const user = await requireUser();
  if ("response" in user) return user.response;
  const profile = await getProfile(user.userId);
  if (!profile) return profileNotFound().response;

  const parsed = await readBody(request, z.object({ token: z.string().max(250) }));
  if ("response" in parsed) return parsed.response;

  await db
    .delete(pushTokens)
    .where(and(eq(pushTokens.token, parsed.data.token), eq(pushTokens.userId, profile.id)));
  return NextResponse.json({ success: true });
}
