import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { householdMembers, notificationLog, pushTokens, userProfiles } from "@/lib/db/schema";
import { loadRecipeContext } from "@/lib/recipe-context";
import { writeDailyNudge } from "@/lib/daily-nudge";
import { sendPush } from "@/lib/push";

/**
 * GET /api/cron/daily-nudge
 * The daily push notification. Vercel's scheduler calls this once a day (vercel.json), sending
 * "Authorization: Bearer <CRON_SECRET>"; any other caller gets 401. Public in proxy.ts (no user),
 * so this secret is the only lock.
 *
 * For every household with someone due today (notifications on, a registered phone): write ONE message
 * from the shared kitchen (AI, with a plain fallback), then for each of those members claim today's row
 * in notification_log (so a retry never sends twice) and send.
 */

export const maxDuration = 60;
const CONCURRENCY = 8;
const KIND = "daily";

/** Today in US Eastern, "YYYY-MM-DD": one notification per user per Eastern day */
function easternDay(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    console.error("[daily-nudge] CRON_SECRET isn't set; nothing sent");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const day = easternDay();
  const tokens = await db
    .select({ userId: pushTokens.userId, token: pushTokens.token })
    .from(pushTokens)
    .innerJoin(userProfiles, eq(userProfiles.id, pushTokens.userId))
    .where(eq(userProfiles.notificationsEnabled, true));

  const tokensByUser = new Map<number, string[]>();
  for (const t of tokens) tokensByUser.set(t.userId, [...(tokensByUser.get(t.userId) ?? []), t.token]);

  // Skip anyone already sent today (e.g. a retry of this job)
  const userIds = [...tokensByUser.keys()];
  const done =
    userIds.length > 0
      ? await db
          .select({ userId: notificationLog.userId })
          .from(notificationLog)
          .where(and(eq(notificationLog.sentOn, day), eq(notificationLog.kind, KIND), inArray(notificationLog.userId, userIds)))
      : [];
  const alreadySent = new Set(done.map((d) => d.userId));
  const todo = userIds.filter((id) => !alreadySent.has(id));

  // One idea per household (everyone shares the kitchen), sent to each member who's due one
  const memberships = todo.length
    ? await db
        .select({ profileId: householdMembers.profileId, householdId: householdMembers.householdId })
        .from(householdMembers)
        .where(inArray(householdMembers.profileId, todo))
    : [];
  const byHousehold = new Map<number, number[]>();
  for (const m of memberships) byHousehold.set(m.householdId, [...(byHousehold.get(m.householdId) ?? []), m.profileId]);
  // Anyone not in a household yet (shouldn't happen) still gets their own idea
  for (const userId of todo) if (!memberships.some((m) => m.profileId === userId)) byHousehold.set(-userId, [userId]);

  let sent = 0;
  let fallbacks = 0;
  const groups = [...byHousehold.values()];
  for (let i = 0; i < groups.length; i += CONCURRENCY) {
    await Promise.all(
      groups.slice(i, i + CONCURRENCY).map(async (userIdsInHousehold) => {
        try {
          const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.id, userIdsInHousehold[0]));
          if (!profile) return;
          const nudge = await writeDailyNudge(await loadRecipeContext(profile));
          if (nudge.source === "fallback") fallbacks++;

          for (const userId of userIdsInHousehold) {
            // Claim today first: if another run got here, it already sent
            const claimed = await db
              .insert(notificationLog)
              .values({ userId, sentOn: day, kind: KIND, message: nudge.message })
              .onConflictDoNothing()
              .returning({ id: notificationLog.id });
            if (claimed.length === 0) continue;

            const accepted = await sendPush(
              (tokensByUser.get(userId) ?? []).map((to) => ({
                to,
                body: nudge.message,
                data: { screen: "recipe-chat", ask: nudge.ask },
              }))
            );
            if (accepted > 0) sent++;
            // Nothing went out: release today's row so a later run can try again
            else await db.delete(notificationLog).where(eq(notificationLog.id, claimed[0].id));
          }
        } catch (err) {
          console.error(`[daily-nudge] failed for one household:`, err);
        }
      })
    );
  }

  console.log(`[daily-nudge] ${day}: sent ${sent} of ${todo.length} (${fallbacks} plain), ${alreadySent.size} already sent`);
  return NextResponse.json({ day, users: todo.length, sent, fallbacks, alreadySent: alreadySent.size });
}
