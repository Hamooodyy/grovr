/**
 * Undoes scripts/migrate-households.ts: drops the household columns and tables. Existing data was
 * only tagged, never changed, so nothing else is lost. Refuses to run without --yes.
 * Prints the database host first:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/rollback-households.ts --yes
 * Only before any server code that uses households has deployed (that code needs these columns).
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

const TABLES = ["pantry_items", "shopping_list_items", "user_food_preferences", "saved_recipes", "recipe_feedback"];

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  if (!process.argv.includes("--yes")) {
    console.log("Not run: add --yes to drop the household tables and columns.");
    return;
  }
  await db.execute(sql`ALTER TABLE shopping_list_items DROP COLUMN IF EXISTS added_by_profile_id`);
  for (const t of TABLES) await db.execute(sql.raw(`ALTER TABLE ${t} DROP COLUMN IF EXISTS household_id`));
  await db.execute(sql`DROP TABLE IF EXISTS household_invites`);
  await db.execute(sql`DROP TABLE IF EXISTS household_members`);
  await db.execute(sql`DROP TABLE IF EXISTS households`);
  for (const c of ["household_notice", "display_name", "email"]) {
    await db.execute(sql.raw(`ALTER TABLE user_profiles DROP COLUMN IF EXISTS ${c}`));
  }
  console.log("rolled back");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
