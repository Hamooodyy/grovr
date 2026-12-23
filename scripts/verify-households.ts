/**
 * Checks the household backfill (read-only): row counts per table, untagged rows, and that every
 * person is in exactly one household. Run before and after scripts/migrate-households.ts.
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/verify-households.ts
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

const TABLES = ["pantry_items", "shopping_list_items", "user_food_preferences", "saved_recipes", "recipe_feedback"];

const one = async (q: ReturnType<typeof sql>) => Number(((await db.execute(q)).rows[0] as { n: number | string }).n);
const exists = async (table: string, column?: string) =>
  (await one(
    sql`SELECT count(*) AS n FROM information_schema.columns WHERE table_name = ${table} ${column ? sql`AND column_name = ${column}` : sql``}`
  )) > 0;

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  const migrated = await exists("households");
  for (const t of TABLES) {
    const total = await one(sql.raw(`SELECT count(*) AS n FROM ${t}`));
    const untagged = migrated && (await exists(t, "household_id")) ? await one(sql.raw(`SELECT count(*) AS n FROM ${t} WHERE household_id IS NULL`)) : null;
    console.log(`${t.padEnd(24)} rows ${String(total).padStart(5)}${untagged === null ? "" : `   untagged ${untagged}`}`);
  }
  const profiles = await one(sql`SELECT count(*) AS n FROM user_profiles`);
  if (!migrated) {
    console.log(`profiles ${profiles} (households not created yet)`);
    return;
  }
  const members = await one(sql`SELECT count(*) AS n FROM household_members`);
  const households = await one(sql`SELECT count(*) AS n FROM households`);
  const noHousehold = await one(sql`SELECT count(*) AS n FROM user_profiles p WHERE NOT EXISTS (SELECT 1 FROM household_members m WHERE m.profile_id = p.id)`);
  const ownerMismatch = await one(
    sql`SELECT count(*) AS n FROM households h WHERE NOT EXISTS (SELECT 1 FROM household_members m WHERE m.household_id = h.id AND m.profile_id = h.owner_profile_id AND m.role = 'owner')`
  );
  const wrongTag = await one(
    sql.raw(
      TABLES.map((t) => `SELECT count(*) AS n FROM ${t} t JOIN household_members m ON m.profile_id = t.user_id WHERE t.household_id <> m.household_id`)
        .map((q) => `(${q})`)
        .join(" + ")
        .replace(/^/, "SELECT ")
        .concat(" AS n")
    )
  );
  console.log(`profiles ${profiles}, households ${households}, memberships ${members}`);
  console.log(`people without a household: ${noHousehold}`);
  console.log(`households whose owner isn't their owner-member: ${ownerMismatch}`);
  console.log(`rows tagged with a household other than their owner's: ${wrongTag}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
