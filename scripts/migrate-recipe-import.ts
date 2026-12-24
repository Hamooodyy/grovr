/**
 * Recipe import: source and diet-warning fields on saved recipes, and the recipe_imports table
 * for video imports read in the background. Safe to run more than once (IF NOT EXISTS).
 * Not drizzle-kit push: that would also try to drop the legacy user_profiles.preferred_store column.
 *
 * Prints the database host first. Runs against whatever POSTGRES_URL points at:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/migrate-recipe-import.ts
 * Production needs Ahmad's OK, and has to run BEFORE the server code that reads these columns deploys.
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  await db.execute(sql`ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS source_url text`);
  await db.execute(sql`ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS source_name text`);
  await db.execute(sql`ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS diet_warnings jsonb`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS recipe_imports (
      id serial PRIMARY KEY,
      household_id integer NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      user_id integer NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
      status text NOT NULL,
      result jsonb,
      error text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_recipe_imports_household ON recipe_imports (household_id)`);
  console.log("done");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
