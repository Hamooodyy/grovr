/**
 * Writes today's notification for each user in the database WITHOUT sending anything,
 * so the messages can be checked. Uses whatever POSTGRES_URL points at (the dev copy locally).
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/preview-daily-nudge.ts
 */

import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { loadRecipeContext } from "@/lib/recipe-context";
import { writeDailyNudge } from "@/lib/daily-nudge";

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  const profiles = await db.select().from(userProfiles);
  for (const [i, profile] of profiles.entries()) {
    const ctx = await loadRecipeContext(profile);
    const started = Date.now();
    const nudge = await writeDailyNudge(ctx);
    const diet = [...ctx.dislikes, ...ctx.restrictions];
    console.log(`\nUser ${i + 1} (${ctx.pantryList.length} kitchen items${diet.length ? `; never eats: ${diet.join(", ")}` : ""})`);
    console.log(`  [${nudge.source}, ${((Date.now() - started) / 1000).toFixed(1)}s] ${nudge.message}`);
    console.log(`  tap → chat: "${nudge.ask}"`);
  }
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
