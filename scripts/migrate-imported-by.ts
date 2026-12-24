/**
 * "Imported by Sam": marks which saved recipes came from the import screen (photos and pasted text
 * have no source link, so it can't be told from the other fields). Recipes already saved with a
 * source link are imported ones. Safe to run more than once.
 *
 * Prints the database host first. Runs against whatever POSTGRES_URL points at:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/migrate-imported-by.ts
 * Production needs Ahmad's OK, and has to run BEFORE the server code that reads this column deploys.
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  await db.execute(sql`ALTER TABLE saved_recipes ADD COLUMN IF NOT EXISTS imported boolean NOT NULL DEFAULT false`);
  const marked = await db.execute(sql`UPDATE saved_recipes SET imported = true WHERE source_url IS NOT NULL AND imported = false`);
  console.log("marked imported:", marked.rowCount ?? 0);
  console.log("done");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
