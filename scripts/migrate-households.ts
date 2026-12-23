/**
 * Phase 1 of shared households: adds the household tables and columns, then puts everyone
 * who isn't in a household yet into a household of one (as its owner) and tags their kitchen,
 * list, preferences, cookbook and ratings with it.
 *
 * Only ADDS: existing rows are tagged, never changed otherwise, so nothing users see changes.
 * Safe to run any number of times: every step only fills in what's missing. Run it once before
 * the households server deploys and again right after, to tag rows the old server added between.
 * Undo: scripts/rollback-households.ts.
 *
 * Prints the database host first. Runs against whatever POSTGRES_URL points at:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/migrate-households.ts
 * Production needs Ahmad's OK, and must run BEFORE any server code that reads these columns deploys.
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** The tables whose rows belong to a household (all have user_id today) */
export const HOUSEHOLD_TABLES = [
  "pantry_items",
  "shopping_list_items",
  "user_food_preferences",
  "saved_recipes",
  "recipe_feedback",
] as const;

async function createSchema() {
  await db.execute(sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS email text`);
  await db.execute(sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS display_name text`);
  await db.execute(sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS household_notice text`);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS households (
      id serial PRIMARY KEY,
      owner_profile_id integer REFERENCES user_profiles(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS household_members (
      id serial PRIMARY KEY,
      household_id integer NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      profile_id integer NOT NULL UNIQUE REFERENCES user_profiles(id) ON DELETE CASCADE,
      role text NOT NULL,
      joined_at timestamptz NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_household_members_household ON household_members (household_id)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS household_invites (
      id serial PRIMARY KEY,
      household_id integer NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      invited_by_profile_id integer REFERENCES user_profiles(id) ON DELETE SET NULL,
      email text NOT NULL,
      status text NOT NULL DEFAULT 'pending',
      created_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL,
      responded_at timestamptz,
      cancel_seen_at timestamptz
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_household_invites_email ON household_invites (email)`);
  await db.execute(
    sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_household_invites_pending ON household_invites (household_id, email) WHERE status = 'pending'`
  );

  for (const t of HOUSEHOLD_TABLES) {
    await db.execute(sql.raw(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS household_id integer REFERENCES households(id) ON DELETE CASCADE`));
  }
  await db.execute(
    sql`ALTER TABLE shopping_list_items ADD COLUMN IF NOT EXISTS added_by_profile_id integer REFERENCES user_profiles(id) ON DELETE SET NULL`
  );
  const indexNames: Record<(typeof HOUSEHOLD_TABLES)[number], string> = {
    pantry_items: "idx_pantry_household",
    shopping_list_items: "idx_shopping_list_household",
    user_food_preferences: "idx_food_prefs_household",
    saved_recipes: "idx_saved_recipes_household",
    recipe_feedback: "idx_recipe_feedback_household",
  };
  for (const t of HOUSEHOLD_TABLES) {
    await db.execute(sql.raw(`CREATE INDEX IF NOT EXISTS ${indexNames[t]} ON ${t} (household_id)`));
  }
}

/** Everyone not in a household gets one of their own; then every untagged row gets its owner's household. One transaction. */
async function backfill() {
  const statements = [
    // A household for each person who has neither a membership nor a household they own
    db.execute(sql`
      INSERT INTO households (owner_profile_id)
      SELECT p.id FROM user_profiles p
      WHERE NOT EXISTS (SELECT 1 FROM household_members m WHERE m.profile_id = p.id)
        AND NOT EXISTS (SELECT 1 FROM households h WHERE h.owner_profile_id = p.id)`),
    // Each owner without a membership becomes the owner-member of their household
    db.execute(sql`
      INSERT INTO household_members (household_id, profile_id, role)
      SELECT h.id, h.owner_profile_id, 'owner' FROM households h
      WHERE h.owner_profile_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM household_members m WHERE m.profile_id = h.owner_profile_id)`),
    ...HOUSEHOLD_TABLES.map((t) =>
      db.execute(
        sql.raw(`
          UPDATE ${t} AS t SET household_id = m.household_id
          FROM household_members m
          WHERE t.household_id IS NULL AND m.profile_id = t.user_id`)
      )
    ),
    db.execute(sql`UPDATE shopping_list_items SET added_by_profile_id = user_id WHERE added_by_profile_id IS NULL`),
  ];
  // neon-http runs a batch as one transaction: all of it lands, or none
  await db.batch(statements as unknown as Parameters<typeof db.batch>[0]);
}

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  await createSchema();
  console.log("schema: ready");
  await backfill();
  console.log("backfill: done");
}

if (process.argv[1]?.includes("migrate-households")) {
  main().then(
    () => process.exit(0),
    (err) => {
      console.error(err);
      process.exit(1);
    }
  );
}
