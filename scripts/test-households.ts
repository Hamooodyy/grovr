/**
 * Tests every household operation in lib/households.ts against a real database, with throwaway
 * test accounts it creates and deletes. REFUSES to run against production.
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/test-households.ts
 */

import { eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import type { Profile } from "@/lib/auth";
import {
  acceptInvite,
  acceptPreview,
  cancelInvite,
  declineInvite,
  ensureHousehold,
  householdView,
  HouseholdError,
  leaveHousehold,
  makeOwner,
  prepareAccountDeletion,
  removeMember,
  sendInvite,
} from "@/lib/households";

const PROD_HOST = "ep-square-lab";
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? `  (${detail})` : ""}`);
};
async function expectError(label: string, code: string, fn: () => Promise<unknown>) {
  try {
    await fn();
    check(label, false, "no error");
  } catch (err) {
    check(label, err instanceof HouseholdError && err.code === code, err instanceof HouseholdError ? err.code : String(err));
  }
}

const n = async (q: ReturnType<typeof sql>) => Number(((await db.execute(q)).rows[0] as { n: number }).n);
const items = (h: number) => n(sql`SELECT count(*) AS n FROM pantry_items WHERE household_id = ${h}`);
const qty = async (h: number, name: string) =>
  Number(((await db.execute(sql`SELECT quantity AS n FROM pantry_items WHERE household_id = ${h} AND canonical_name = ${name}`)).rows[0] as { n: number })?.n ?? NaN);

async function makeUser(tag: string, name: string): Promise<{ p: Profile; email: string }> {
  const email = `${tag}@households-test.invalid`;
  const [p] = await db.insert(userProfiles).values({ clerkUserId: `test_hh_${tag}`, email, displayName: name }).returning();
  const h = await ensureHousehold(p.id);
  await db.execute(sql`
    INSERT INTO pantry_items (user_id, household_id, name, canonical_name, category, quantity, unit, status)
    VALUES (${p.id}, ${h}, 'Eggs', 'eggs', 'fridge', 6, 'ct', 'fresh'),
           (${p.id}, ${h}, ${`${tag} item`}, ${`${tag} item`}, 'pantry', 1, 'ct', 'fresh')`);
  await db.execute(sql`INSERT INTO user_food_preferences (user_id, household_id, preference, type) VALUES (${p.id}, ${h}, 'Peanuts', 'dislike'), (${p.id}, ${h}, ${`${tag} like`}, 'like')`);
  await db.execute(sql`INSERT INTO shopping_list_items (user_id, household_id, added_by_profile_id, name) VALUES (${p.id}, ${h}, ${p.id}, ${`${tag} list`})`);
  await db.execute(sql`INSERT INTO recipe_feedback (user_id, household_id, recipe_title, feedback) VALUES (${p.id}, ${h}, 'Shared Pasta', ${tag === "maya" ? "like" : "dislike"})`);
  return { p, email };
}
const reload = async (p: Profile) => (await db.select().from(userProfiles).where(eq(userProfiles.id, p.id)))[0];

async function main() {
  const host = new URL(process.env.POSTGRES_URL!).host;
  console.log("database:", host.split(".")[0]);
  if (host.startsWith(PROD_HOST)) {
    console.log("Refusing to run against production.");
    process.exit(1);
  }
  await cleanup();

  const maya = await makeUser("maya", "Maya Chen");
  const sam = await makeUser("sam", "Sam Patel");
  const alex = await makeUser("alex", "Alex Kim");
  const hM = await ensureHousehold(maya.p.id);
  const hS = await ensureHousehold(sam.p.id);

  // Invites
  await expectError("can't invite your own email", "own_email", () => sendInvite(maya.p, maya.email.toUpperCase(), [maya.email]));
  await sendInvite(maya.p, ` ${sam.email} `, [maya.email]);
  await sendInvite(maya.p, sam.email, [maya.email]); // renews, no duplicate
  check("one pending invite per email", (await n(sql`SELECT count(*) AS n FROM household_invites WHERE household_id = ${hM} AND status = 'pending'`)) === 1);
  const samView = await householdView(sam.p, [sam.email]);
  check("Sam sees Maya's invite", samView.invites.length === 1 && samView.invites[0].fromFirstName === "Maya");
  const inviteId = samView.invites[0].id;
  await expectError("Alex can't accept Sam's invite", "invite_not_found", () => acceptInvite(alex.p, inviteId, [alex.email], "combine"));
  await expectError("Alex can't cancel Maya's invite", "invite_not_found", () => cancelInvite(alex.p, inviteId));
  const preview = await acceptPreview(sam.p, inviteId, [sam.email]);
  check("accept preview counts", preview.myItems === 2 && preview.theirItems === 2 && preview.blockedBy === null, JSON.stringify(preview));

  // Sam joins, combining kitchens
  await acceptInvite(sam.p, inviteId, [sam.email], "combine");
  check("Sam is now in Maya's household", (await ensureHousehold(sam.p.id)) === hM);
  check("eggs merged: 6 + 6 = 12", (await qty(hM, "eggs")) === 12);
  check("kitchen combined to 3 items", (await items(hM)) === 3);
  check("Sam's old household is gone", (await n(sql`SELECT count(*) AS n FROM households WHERE id = ${hS}`)) === 0);
  check("duplicate preference not doubled", (await n(sql`SELECT count(*) AS n FROM user_food_preferences WHERE household_id = ${hM} AND lower(preference) = 'peanuts'`)) === 1);
  check("Maya's rating won the clash", ((await db.execute(sql`SELECT feedback AS n FROM recipe_feedback WHERE household_id = ${hM} AND recipe_title = 'Shared Pasta'`)).rows as Array<{ n: string }>).map((r) => r.n).join() === "like");
  check("both lists combined", (await n(sql`SELECT count(*) AS n FROM shopping_list_items WHERE household_id = ${hM}`)) === 2);
  await expectError("accepting twice fails", "invite_not_found", () => acceptInvite(sam.p, inviteId, [sam.email], "combine"));

  // Alex joins with "use theirs" (their kitchen is removed)
  await sendInvite(sam.p, alex.email, [sam.email]); // a member can invite
  const alexInvite = (await householdView(alex.p, [alex.email])).invites[0];
  check("Alex's invite names the owner's household", alexInvite?.householdOwnerFirstName === "Maya");
  await acceptInvite(alex.p, alexInvite.id, [alex.email], "theirs");
  check("Alex's own kitchen dropped, Maya's kept", (await items(hM)) === 3);

  // Blocked: Alex can't accept another invite while sharing
  const jo = await makeUser("jo", "Jo Ruiz");
  await sendInvite(jo.p, alex.email, [jo.email]);
  const joInvite = (await householdView(alex.p, [alex.email])).invites[0];
  check("blocked preview says whose household", (await acceptPreview(alex.p, joInvite.id, [alex.email])).blockedBy === "Maya");
  await expectError("can't accept while in a shared household", "in_shared_household", () => acceptInvite(alex.p, joInvite.id, [alex.email], "combine"));

  // Cancel and decline
  await cancelInvite(jo.p, joInvite.id);
  const alexAfterCancel = await householdView(alex.p, [alex.email]);
  check("cancelled invite shows once", alexAfterCancel.cancelledInvites.length === 1 && (await householdView(alex.p, [alex.email])).cancelledInvites.length === 0);
  await sendInvite(jo.p, alex.email, [jo.email]);
  const again = (await householdView(alex.p, [alex.email])).invites[0];
  await declineInvite(again.id, [alex.email]);
  check("declined invite disappears for the inviter", (await householdView(jo.p, [jo.email])).sentInvites.length === 0);

  // Roles
  await expectError("a member can't remove people", "not_owner", () => removeMember(sam.p, alex.p.id));
  await expectError("the owner can't leave while others remain", "owner_must_transfer", () => leaveHousehold(maya.p));
  await makeOwner(maya.p, sam.p.id);
  const mayaView = await householdView(maya.p, [maya.email]);
  check("Sam is owner now", mayaView.members.find((m) => m.profileId === sam.p.id)?.role === "owner" && mayaView.role === "member");

  // Maya leaves with a copy
  const before = await items(hM);
  await leaveHousehold(maya.p);
  const hMaya = await ensureHousehold(maya.p.id);
  check("Maya got her own household", hMaya !== hM);
  check("Maya's copy has the whole kitchen", (await items(hMaya)) === before);
  check("the household kept its kitchen", (await items(hM)) === before);
  check("rows Maya added stay, handed to the owner", (await n(sql`SELECT count(*) AS n FROM pantry_items WHERE household_id = ${hM} AND user_id = ${maya.p.id}`)) === 0);

  // Sam removes Alex: Alex gets a copy and a one-time notice
  await removeMember(sam.p, alex.p.id);
  const alexNow = await reload(alex.p);
  check("removed member gets a notice", alexNow.householdNotice?.startsWith("You're no longer in Sam's household") === true, alexNow.householdNotice ?? "");
  const alexView = await householdView(alexNow, [alex.email]);
  check("notice shows once", alexView.notice !== null && (await householdView(await reload(alex.p), [alex.email])).notice === null);
  check("Alex has their own copy", (await items(alexView.householdId)) === before);

  // Full household
  const extra = [];
  for (const t of ["m1", "m2", "m3", "m4", "m5"]) {
    const u = await makeUser(t, t.toUpperCase());
    await sendInvite(sam.p, u.email, [sam.email]);
    const inv = (await householdView(u.p, [u.email])).invites[0];
    if (inv) await acceptInvite(u.p, inv.id, [u.email], "theirs").catch(() => {});
    extra.push(u);
  }
  await expectError("a 7th person can't be invited", "household_full", () => sendInvite(sam.p, "seventh@households-test.invalid", [sam.email]));

  // Account deletion keeps shared data
  const shared = await items(hS === hM ? hM : hM);
  await prepareAccountDeletion(sam.p);
  await db.delete(userProfiles).where(eq(userProfiles.id, sam.p.id));
  check("the household kept its kitchen after the owner deleted their account", (await items(hM)) === shared);
  check("the longest-standing member became owner", (await n(sql`SELECT count(*) AS n FROM households WHERE id = ${hM} AND owner_profile_id = ${extra[0].p.id}`)) === 1);

  // Invites can't outlive their sender's membership (security review, Dec 2026)
  const ow = await makeUser("ow", "Owen Owner");
  const mem = await makeUser("mem", "Mia Member");
  await sendInvite(ow.p, mem.email, [ow.email]);
  await acceptInvite(mem.p, (await householdView(mem.p, [mem.email])).invites[0].id, [mem.email], "theirs");
  const hO = await ensureHousehold(ow.p.id);
  await sendInvite(mem.p, "alt1@households-test.invalid", [mem.email]);
  await sendInvite(mem.p, "alt2@households-test.invalid", [mem.email]);
  const ownerSees = (await householdView(ow.p, [ow.email])).sentInvites;
  check("the owner can cancel a member's invite (shown)", ownerSees.every((i) => i.canCancel));
  await cancelInvite(ow.p, ownerSees.find((i) => i.email === "alt2@households-test.invalid")!.id);
  check("...and it's cancelled", (await n(sql`SELECT count(*) AS n FROM household_invites WHERE email = 'alt2@households-test.invalid' AND status = 'cancelled'`)) === 1);
  await expectError("a member can't cancel someone else's invite", "invite_not_found", async () => {
    await sendInvite(ow.p, "alt3@households-test.invalid", [ow.email]);
    const id = (await householdView(mem.p, [mem.email])).sentInvites.find((i) => i.email === "alt3@households-test.invalid")!.id;
    await cancelInvite(mem.p, id);
  });
  await removeMember(ow.p, mem.p.id);
  check("removing a member cancels the invites they sent", (await n(sql`SELECT count(*) AS n FROM household_invites WHERE household_id = ${hO} AND email = 'alt1@households-test.invalid' AND status = 'pending'`)) === 0);
  // An invite whose sender has left (made by hand: the paths above all cancel) is hidden and refused
  const alt = await makeUser("alt", "Alt Account");
  await db.execute(sql`INSERT INTO household_invites (household_id, invited_by_profile_id, email, status, expires_at) VALUES (${hO}, ${mem.p.id}, ${alt.email}, 'pending', now() + interval '30 days')`);
  check("an invite from someone no longer in the household isn't shown", (await householdView(alt.p, [alt.email])).invites.length === 0);
  const orphan = ((await db.execute(sql`SELECT id FROM household_invites WHERE email = ${alt.email} AND status = 'pending'`)).rows[0] as { id: number }).id;
  await expectError("...and can't be accepted", "invite_cancelled", () => acceptInvite(alt.p, orphan, [alt.email], "combine"));
  check("the owner's household is still just the owner", (await n(sql`SELECT count(*) AS n FROM household_members WHERE household_id = ${hO}`)) === 1);

  await cleanup();
  console.log(failures === 0 ? "\nAll household checks passed." : `\n${failures} check(s) FAILED.`);
  process.exit(failures === 0 ? 0 : 1);
}

/** Removes every test account and its households */
async function cleanup() {
  const ids = (await db.select({ id: userProfiles.id }).from(userProfiles).where(sql`${userProfiles.clerkUserId} LIKE 'test_hh_%'`)).map((r) => r.id);
  if (ids.length === 0) return;
  await db.execute(sql`DELETE FROM households WHERE id IN (SELECT household_id FROM household_members WHERE profile_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}))`);
  await db.execute(sql`DELETE FROM households WHERE owner_profile_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  await db.execute(sql`DELETE FROM household_invites WHERE email LIKE '%@households-test.invalid'`);
  await db.delete(userProfiles).where(inArray(userProfiles.id, ids));
}

main().catch(async (err) => {
  console.error(err);
  await cleanup().catch(() => {});
  process.exit(1);
});
