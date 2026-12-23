/**
 * Households: the people who cook and shop together. Everyone is in exactly one; a new account
 * starts in a household of one, as its owner. The kitchen, shopping list, food preferences,
 * cookbook and ratings belong to the household (household_id), so every data route scopes by the
 * caller's household — get it from requireHousehold(), never from the request.
 *
 * Rules (mobile/grovr-households/HOUSEHOLDS.md): up to 6 members, one owner; invites by email
 * (the inviter never learns whether the email has an account); only the invited account accepts;
 * one household at a time; leaving or being removed takes a copy of the household's data.
 */

import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { householdInvites, householdMembers, households, userProfiles } from "@/lib/db/schema";
import { getProfile, profileNotFound, requireUser, type Profile } from "@/lib/auth";

export const MAX_MEMBERS = 6;
const INVITE_DAYS = 30;
const MAX_INVITES_PER_DAY = 20; // per person: enough for real use, not for spamming emails

/** A rule the request broke; routes turn it into a 4xx with `code` and the app's words. */
export class HouseholdError extends Error {
  constructor(
    public code: string,
    public status: number,
    message: string
  ) {
    super(message);
  }
}

// ── Membership ──

/** The household this person is in, creating their own (as owner) if they have none. */
export async function ensureHousehold(profileId: number): Promise<number> {
  const [membership] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.profileId, profileId));
  if (membership) return membership.householdId;

  const [household] = await db.insert(households).values({ ownerProfileId: profileId }).returning({ id: households.id });
  const [joined] = await db
    .insert(householdMembers)
    .values({ householdId: household.id, profileId, role: "owner" })
    .onConflictDoNothing({ target: householdMembers.profileId })
    .returning({ householdId: householdMembers.householdId });
  if (joined) return joined.householdId;

  // Two first requests raced: the other one's household won. Drop the spare one.
  await db.delete(households).where(eq(households.id, household.id));
  const [winner] = await db
    .select({ householdId: householdMembers.householdId })
    .from(householdMembers)
    .where(eq(householdMembers.profileId, profileId));
  return winner.householdId;
}

/**
 * For data routes: the signed-in user, their profile and their household.
 * Every read and write of kitchen, list, preferences, cookbook or ratings is scoped to householdId.
 */
export async function requireHousehold(): Promise<
  { userId: string; profile: Profile; householdId: number } | { response: Response }
> {
  const user = await requireUser();
  if ("response" in user) return user;
  const profile = await getProfile(user.userId);
  if (!profile) return profileNotFound();
  return { userId: user.userId, profile, householdId: await ensureHousehold(profile.id) };
}

interface Member {
  profileId: number;
  role: "owner" | "member";
  joinedAt: Date;
  name: string | null;
  email: string | null;
}

async function membersOf(householdId: number): Promise<Member[]> {
  const rows = await db
    .select({
      profileId: householdMembers.profileId,
      role: householdMembers.role,
      joinedAt: householdMembers.joinedAt,
      name: userProfiles.displayName,
      email: userProfiles.email,
    })
    .from(householdMembers)
    .innerJoin(userProfiles, eq(userProfiles.id, householdMembers.profileId))
    .where(eq(householdMembers.householdId, householdId))
    .orderBy(householdMembers.joinedAt);
  return rows.map((r) => ({ ...r, role: r.role === "owner" ? "owner" : "member" }));
}

/** "Sam" from "Sam Patel"; "sam" from sam@example.com when there's no name */
export function firstName(name: string | null, email: string | null): string {
  const first = name?.trim().split(/\s+/)[0];
  if (first) return first;
  return email?.split("@")[0] || "Someone";
}

/** "Sam's household" uses the owner's first name */
async function ownerFirstName(householdId: number): Promise<string> {
  const [owner] = await db
    .select({ name: userProfiles.displayName, email: userProfiles.email })
    .from(households)
    .innerJoin(userProfiles, eq(userProfiles.id, households.ownerProfileId))
    .where(eq(households.id, householdId));
  return firstName(owner?.name ?? null, owner?.email ?? null);
}

/** Keeps the profile's name and email in step with Clerk (invites match on email; screens show names). */
export async function syncIdentity(profile: Profile, identity: { email: string | null; name: string | null }) {
  if (profile.email === identity.email && profile.displayName === identity.name) return;
  await db
    .update(userProfiles)
    .set({ email: identity.email, displayName: identity.name })
    .where(eq(userProfiles.id, profile.id));
}

// ── What the app shows ──

export interface HouseholdView {
  householdId: number;
  role: "owner" | "member";
  ownerFirstName: string;
  members: Array<{ profileId: number; name: string | null; email: string | null; role: "owner" | "member"; isMe: boolean }>;
  /** Pending invites sent from this household; the sender or the owner can cancel */
  sentInvites: Array<{ id: number; email: string; sentByMe: boolean; canCancel: boolean }>;
  /** Pending invites to me, from other households */
  invites: Array<{ id: number; fromName: string; fromFirstName: string; householdOwnerFirstName: string }>;
  /** Invites to me that were cancelled before I answered (shown once) */
  cancelledInvites: Array<{ id: number; fromName: string; fromFirstName: string }>;
  /** One-time message, e.g. after being removed (cleared once read) */
  notice: string | null;
}

/** Everything the household screens need. myEmails = the caller's verified emails (from Clerk), lowercased. */
export async function householdView(profile: Profile, myEmails: string[]): Promise<HouseholdView> {
  const householdId = await ensureHousehold(profile.id);
  const members = await membersOf(householdId);
  const me = members.find((m) => m.profileId === profile.id);

  const sent = await db
    .select({ id: householdInvites.id, email: householdInvites.email, by: householdInvites.invitedByProfileId })
    .from(householdInvites)
    .where(
      and(
        eq(householdInvites.householdId, householdId),
        eq(householdInvites.status, "pending"),
        sql`${householdInvites.expiresAt} > now()`
      )
    )
    .orderBy(householdInvites.createdAt);

  let invites: HouseholdView["invites"] = [];
  let cancelledInvites: HouseholdView["cancelledInvites"] = [];
  if (myEmails.length > 0) {
    const incoming = await db.execute(sql`
      SELECT i.id, i.status, i.household_id, p.display_name AS name, p.email AS email
      FROM household_invites i
      LEFT JOIN user_profiles p ON p.id = i.invited_by_profile_id
      WHERE i.email IN (${sql.join(myEmails.map((e) => sql`${e}`), sql`, `)})
        AND i.household_id <> ${householdId}
        AND (
          (i.status = 'pending' AND i.expires_at > now() AND EXISTS (
            SELECT 1 FROM household_members m WHERE m.household_id = i.household_id AND m.profile_id = i.invited_by_profile_id))
          OR (i.status = 'cancelled' AND i.cancel_seen_at IS NULL))
      ORDER BY i.created_at`);
    const rows = incoming.rows as Array<{ id: number; status: string; household_id: number; name: string | null; email: string | null }>;
    for (const r of rows) {
      const from = firstName(r.name, r.email);
      // Full name for "Sam Patel and Jordan Lee each invited you"
      const fromName = r.name?.trim() || from;
      if (r.status === "pending") {
        invites.push({ id: r.id, fromName, fromFirstName: from, householdOwnerFirstName: await ownerFirstName(r.household_id) });
      } else {
        cancelledInvites.push({ id: r.id, fromName, fromFirstName: from });
      }
    }
    invites = invites.slice(0, 10);
    cancelledInvites = cancelledInvites.slice(0, 3);
    if (cancelledInvites.length > 0) {
      // Shown once
      await db.execute(
        sql`UPDATE household_invites SET cancel_seen_at = now() WHERE id IN (${sql.join(cancelledInvites.map((c) => sql`${c.id}`), sql`, `)})`
      );
    }
  }

  const notice = profile.householdNotice;
  if (notice) await db.update(userProfiles).set({ householdNotice: null }).where(eq(userProfiles.id, profile.id));

  return {
    householdId,
    role: me?.role ?? "owner",
    ownerFirstName: await ownerFirstName(householdId),
    members: members.map((m) => ({ profileId: m.profileId, name: m.name, email: m.email, role: m.role, isMe: m.profileId === profile.id })),
    sentInvites: sent.map((s) => ({
      id: s.id,
      email: s.email,
      sentByMe: s.by === profile.id,
      canCancel: s.by === profile.id || me?.role === "owner",
    })),
    invites,
    cancelledInvites,
    notice,
  };
}

// ── Invites ──

const normalizeEmail = (e: string) => e.trim().toLowerCase();

/** Invite by email. Always succeeds the same way when allowed, whether or not the email has an account. */
export async function sendInvite(profile: Profile, rawEmail: string, myEmails: string[]): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (myEmails.includes(email)) throw new HouseholdError("own_email", 400, "That's your own email.");
  const householdId = await ensureHousehold(profile.id);
  const members = await membersOf(householdId);
  if (members.some((m) => m.email && normalizeEmail(m.email) === email)) {
    throw new HouseholdError("already_member", 400, "They're already in your household.");
  }
  if (members.length >= MAX_MEMBERS) throw new HouseholdError("household_full", 409, "Households can have up to 6 people.");

  const recent = await db.execute(
    sql`SELECT count(*)::int AS n FROM household_invites WHERE invited_by_profile_id = ${profile.id} AND created_at > now() - interval '1 day'`
  );
  if ((recent.rows[0] as { n: number }).n >= MAX_INVITES_PER_DAY) {
    throw new HouseholdError("too_many_invites", 429, "That's a lot of invites for one day. Try again tomorrow.");
  }

  const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
  // One pending invite per email per household: inviting again just renews it
  await db.execute(sql`
    INSERT INTO household_invites (household_id, invited_by_profile_id, email, status, expires_at)
    VALUES (${householdId}, ${profile.id}, ${email}, 'pending', ${expiresAt})
    ON CONFLICT (household_id, email) WHERE status = 'pending'
    DO UPDATE SET expires_at = EXCLUDED.expires_at, invited_by_profile_id = EXCLUDED.invited_by_profile_id`);
}

/** Cancel a pending invite from your household: one you sent, or any of them if you're the owner. */
export async function cancelInvite(profile: Profile, inviteId: number): Promise<void> {
  const householdId = await ensureHousehold(profile.id);
  const me = (await membersOf(householdId)).find((m) => m.profileId === profile.id);
  const done = await db
    .update(householdInvites)
    .set({ status: "cancelled", respondedAt: new Date() })
    .where(
      and(
        eq(householdInvites.id, inviteId),
        eq(householdInvites.householdId, householdId),
        eq(householdInvites.status, "pending"),
        ...(me?.role === "owner" ? [] : [eq(householdInvites.invitedByProfileId, profile.id)])
      )
    )
    .returning({ id: householdInvites.id });
  if (done.length === 0) throw new HouseholdError("invite_not_found", 404, "That invite isn't pending anymore.");
}

async function inviteToMe(inviteId: number, myEmails: string[]) {
  const [invite] = await db.select().from(householdInvites).where(eq(householdInvites.id, inviteId));
  // Only the invited account: the invite's email must be one of the caller's verified emails
  if (!invite || !myEmails.includes(invite.email)) throw new HouseholdError("invite_not_found", 404, "That invite isn't available.");
  if (invite.status === "cancelled") throw new HouseholdError("invite_cancelled", 410, "This invite was cancelled.");
  if (invite.status !== "pending" || invite.expiresAt.getTime() <= Date.now()) {
    throw new HouseholdError("invite_not_found", 404, "That invite isn't available.");
  }
  // An invite only stands while its sender is still in that household (a removed member's
  // old invites must not let anyone back in)
  const [stillThere] = invite.invitedByProfileId
    ? await db
        .select({ id: householdMembers.id })
        .from(householdMembers)
        .where(and(eq(householdMembers.householdId, invite.householdId), eq(householdMembers.profileId, invite.invitedByProfileId)))
    : [];
  if (!stillThere) throw new HouseholdError("invite_cancelled", 410, "This invite was cancelled.");
  return invite;
}

export async function declineInvite(inviteId: number, myEmails: string[]): Promise<void> {
  const invite = await inviteToMe(inviteId, myEmails);
  // The inviter just sees the pending row go away
  await db
    .update(householdInvites)
    .set({ status: "declined", respondedAt: new Date() })
    .where(and(eq(householdInvites.id, invite.id), eq(householdInvites.status, "pending")));
}

/** Counts for the accept sheet: "You have 24 items in your kitchen. Sam's household has 38." */
export async function acceptPreview(profile: Profile, inviteId: number, myEmails: string[]) {
  const invite = await inviteToMe(inviteId, myEmails);
  const mine = await ensureHousehold(profile.id);
  const myMembers = await membersOf(mine);
  const count = async (h: number) =>
    ((await db.execute(sql`SELECT count(*)::int AS n FROM pantry_items WHERE household_id = ${h}`)).rows[0] as { n: number }).n;
  return {
    myItems: await count(mine),
    theirItems: await count(invite.householdId),
    ownerFirstName: await ownerFirstName(invite.householdId),
    // In a household with other people: must leave it first
    blockedBy: myMembers.length > 1 ? await ownerFirstName(mine) : null,
  };
}

/**
 * Join the inviting household. kitchen: "combine" merges my kitchen in (same food and unit add up),
 * "theirs" deletes mine. My list, preferences, cookbook and ratings join theirs (theirs win on a clash).
 * All in one transaction.
 */
export async function acceptInvite(profile: Profile, inviteId: number, myEmails: string[], kitchen: "combine" | "theirs") {
  const invite = await inviteToMe(inviteId, myEmails);
  const mine = await ensureHousehold(profile.id);
  const target = invite.householdId;
  if (mine === target) throw new HouseholdError("already_member", 400, "You're already in this household.");
  if ((await membersOf(mine)).length > 1) {
    throw new HouseholdError("in_shared_household", 409, "Leave your current household first.");
  }
  if ((await membersOf(target)).length >= MAX_MEMBERS) {
    throw new HouseholdError("household_full", 409, "That household already has 6 people.");
  }

  const kitchenOps =
    kitchen === "combine"
      ? [
          // Same food and unit already there: add my quantity to theirs, then drop my row
          db.execute(sql`
            UPDATE pantry_items t SET quantity = COALESCE(t.quantity, 0) + COALESCE(c.quantity, 0)
            FROM pantry_items c
            WHERE c.household_id = ${mine} AND t.household_id = ${target}
              AND t.canonical_name = c.canonical_name AND COALESCE(t.unit, '') = COALESCE(c.unit, '')`),
          db.execute(sql`
            DELETE FROM pantry_items c
            WHERE c.household_id = ${mine} AND EXISTS (
              SELECT 1 FROM pantry_items t WHERE t.household_id = ${target}
                AND t.canonical_name = c.canonical_name AND COALESCE(t.unit, '') = COALESCE(c.unit, ''))`),
          db.execute(sql`UPDATE pantry_items SET household_id = ${target} WHERE household_id = ${mine}`),
        ]
      : [db.execute(sql`DELETE FROM pantry_items WHERE household_id = ${mine}`)];

  await db.batch([
    ...kitchenOps,
    db.execute(sql`UPDATE shopping_list_items SET household_id = ${target} WHERE household_id = ${mine}`),
    db.execute(sql`
      DELETE FROM user_food_preferences c WHERE c.household_id = ${mine} AND EXISTS (
        SELECT 1 FROM user_food_preferences t WHERE t.household_id = ${target}
          AND t.type = c.type AND lower(t.preference) = lower(c.preference))`),
    db.execute(sql`UPDATE user_food_preferences SET household_id = ${target} WHERE household_id = ${mine}`),
    db.execute(sql`
      DELETE FROM saved_recipes c WHERE c.household_id = ${mine} AND EXISTS (
        SELECT 1 FROM saved_recipes t WHERE t.household_id = ${target} AND lower(t.title) = lower(c.title))`),
    db.execute(sql`UPDATE saved_recipes SET household_id = ${target} WHERE household_id = ${mine}`),
    // The household's existing rating wins
    db.execute(sql`
      DELETE FROM recipe_feedback c WHERE c.household_id = ${mine} AND EXISTS (
        SELECT 1 FROM recipe_feedback t WHERE t.household_id = ${target} AND t.recipe_title = c.recipe_title)`),
    db.execute(sql`UPDATE recipe_feedback SET household_id = ${target} WHERE household_id = ${mine}`),
    db.execute(sql`UPDATE household_members SET household_id = ${target}, role = 'member', joined_at = now() WHERE profile_id = ${profile.id}`),
    db.execute(sql`DELETE FROM households WHERE id = ${mine}`),
    db.execute(sql`UPDATE household_invites SET status = 'accepted', responded_at = now() WHERE id = ${invite.id} AND status = 'pending'`),
  ] as unknown as Parameters<typeof db.batch>[0]);
}

// ── Leaving, removing, ownership ──

/**
 * Moves a member out into their own new household with a copy of the household's kitchen, list,
 * preferences, cookbook and ratings. Rows they created in the shared household stay there,
 * handed to `heir` so their account isn't tied to them.
 */
async function moveOutWithCopy(memberId: number, from: number, heir: number, notice: string | null) {
  const [fresh] = await db.insert(households).values({ ownerProfileId: memberId }).returning({ id: households.id });
  try {
    await db.batch([
      db.execute(sql`
        INSERT INTO pantry_items (user_id, household_id, name, canonical_name, category, quantity, unit, added_at, estimated_expiry, status)
        SELECT ${memberId}, ${fresh.id}, name, canonical_name, category, quantity, unit, added_at, estimated_expiry, status
        FROM pantry_items WHERE household_id = ${from}`),
      db.execute(sql`
        INSERT INTO shopping_list_items (user_id, household_id, added_by_profile_id, name, quantity, unit, checked, recipe_title, created_at)
        SELECT ${memberId}, ${fresh.id}, ${memberId}, name, quantity, unit, checked, recipe_title, created_at
        FROM shopping_list_items WHERE household_id = ${from}`),
      db.execute(sql`
        INSERT INTO user_food_preferences (user_id, household_id, preference, type)
        SELECT ${memberId}, ${fresh.id}, preference, type FROM user_food_preferences WHERE household_id = ${from}`),
      db.execute(sql`
        INSERT INTO saved_recipes (user_id, household_id, title, description, cook_time, difficulty, servings, ingredients, instructions, created_at, cooked_at)
        SELECT ${memberId}, ${fresh.id}, title, description, cook_time, difficulty, servings, ingredients, instructions, created_at, cooked_at
        FROM saved_recipes WHERE household_id = ${from}`),
      db.execute(sql`
        INSERT INTO recipe_feedback (user_id, household_id, recipe_title, feedback, reason, created_at)
        SELECT ${memberId}, ${fresh.id}, recipe_title, feedback, reason, created_at FROM recipe_feedback WHERE household_id = ${from}`),
      // What they added to the shared household stays there, now under the heir
      ...["pantry_items", "shopping_list_items", "user_food_preferences", "saved_recipes", "recipe_feedback"].map((t) =>
        db.execute(sql.raw(`UPDATE ${t} SET user_id = ${Number(heir)} WHERE household_id = ${Number(from)} AND user_id = ${Number(memberId)}`))
      ),
      // Invites they sent from the shared household stop with them
      db.execute(sql`UPDATE household_invites SET status = 'cancelled', responded_at = now() WHERE household_id = ${from} AND invited_by_profile_id = ${memberId} AND status = 'pending'`),
      db.execute(sql`UPDATE household_members SET household_id = ${fresh.id}, role = 'owner', joined_at = now() WHERE profile_id = ${memberId}`),
      db.execute(sql`UPDATE user_profiles SET household_notice = ${notice} WHERE id = ${memberId}`),
    ] as unknown as Parameters<typeof db.batch>[0]);
  } catch (err) {
    await db.delete(households).where(eq(households.id, fresh.id));
    throw err;
  }
}

export async function leaveHousehold(profile: Profile): Promise<void> {
  const householdId = await ensureHousehold(profile.id);
  const members = await membersOf(householdId);
  const me = members.find((m) => m.profileId === profile.id)!;
  const others = members.filter((m) => m.profileId !== profile.id);
  if (others.length === 0) throw new HouseholdError("alone", 400, "You're not sharing a household right now.");
  if (me.role === "owner") {
    throw new HouseholdError("owner_must_transfer", 409, "Make someone else the owner before you leave.");
  }
  const [heldBy] = await db.select({ owner: households.ownerProfileId }).from(households).where(eq(households.id, householdId));
  await moveOutWithCopy(profile.id, householdId, heldBy?.owner ?? others[0].profileId, null);
}

export async function removeMember(owner: Profile, memberId: number): Promise<void> {
  const householdId = await ensureHousehold(owner.id);
  const members = await membersOf(householdId);
  const me = members.find((m) => m.profileId === owner.id);
  if (me?.role !== "owner") throw new HouseholdError("not_owner", 403, "Only the owner can remove people.");
  if (memberId === owner.id) throw new HouseholdError("cannot_remove_self", 400, "Use Leave household instead.");
  if (!members.some((m) => m.profileId === memberId)) throw new HouseholdError("not_member", 404, "They're not in your household.");
  const notice = `You're no longer in ${firstName(owner.displayName, owner.email)}'s household. Your kitchen and list are your own again.`;
  await moveOutWithCopy(memberId, householdId, owner.id, notice);
}

export async function makeOwner(owner: Profile, memberId: number): Promise<void> {
  const householdId = await ensureHousehold(owner.id);
  const members = await membersOf(householdId);
  const me = members.find((m) => m.profileId === owner.id);
  if (me?.role !== "owner") throw new HouseholdError("not_owner", 403, "Only the owner can do that.");
  if (memberId === owner.id || !members.some((m) => m.profileId === memberId)) {
    throw new HouseholdError("not_member", 404, "They're not in your household.");
  }
  await db.batch([
    db.update(householdMembers).set({ role: "member" }).where(eq(householdMembers.profileId, owner.id)),
    db.update(householdMembers).set({ role: "owner" }).where(eq(householdMembers.profileId, memberId)),
    db.update(households).set({ ownerProfileId: memberId }).where(eq(households.id, householdId)),
  ]);
}

/**
 * Before an account is deleted: shared data must outlive it. With others in the household, the
 * longest-standing member becomes owner if needed, and everything this person created is handed
 * to them (rows are tied to their account and would otherwise be deleted with it). Alone: the
 * household goes with the account.
 */
export async function prepareAccountDeletion(profile: Profile): Promise<void> {
  const householdId = await ensureHousehold(profile.id);
  const members = await membersOf(householdId);
  const others = members.filter((m) => m.profileId !== profile.id);
  if (others.length === 0) {
    await db.delete(households).where(eq(households.id, householdId));
    return;
  }
  const me = members.find((m) => m.profileId === profile.id)!;
  const heir = others[0]; // members are ordered by when they joined
  await db.batch([
    ...(me.role === "owner"
      ? [
          db.update(householdMembers).set({ role: "owner" }).where(eq(householdMembers.profileId, heir.profileId)),
          db.update(households).set({ ownerProfileId: heir.profileId }).where(eq(households.id, householdId)),
        ]
      : []),
    ...["pantry_items", "shopping_list_items", "user_food_preferences", "saved_recipes", "recipe_feedback"].map((t) =>
      db.execute(
        sql.raw(`UPDATE ${t} SET user_id = ${Number(heir.profileId)} WHERE household_id = ${Number(householdId)} AND user_id = ${Number(profile.id)}`)
      )
    ),
    db.execute(sql`UPDATE shopping_list_items SET added_by_profile_id = NULL WHERE added_by_profile_id = ${profile.id}`),
    db.execute(sql`UPDATE household_invites SET status = 'cancelled', responded_at = now() WHERE household_id = ${householdId} AND invited_by_profile_id = ${profile.id} AND status = 'pending'`),
  ] as unknown as Parameters<typeof db.batch>[0]);
}
