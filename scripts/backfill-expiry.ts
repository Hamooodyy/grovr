/**
 * Recalculates the "use by" date (estimated_expiry) of every kitchen item from its food type
 * (lib/shelf-life.ts), for items added before shelf-life estimates existed. Their stored dates came
 * from the old area defaults, e.g. sriracha in the fridge got 5 days.
 *
 * Safe for the app that's live today: it computes freshness from its own rules and ignores the
 * stored date, so this only changes what the new version shows.
 *
 * Dry run (prints what would change, changes nothing):
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/backfill-expiry.ts
 * Write the new dates:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/backfill-expiry.ts --apply
 */

import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { pantryItems } from "@/lib/db/schema";
import { addDays, computeStatus, inferCategory } from "@/lib/freshness";
import { isPantryCategory } from "@/lib/pantry-upsert";
import { estimateShelfLives, shelfLifeKey } from "@/lib/shelf-life";
import type { PantryCategory } from "@/lib/types";

const BATCH = 40;
const DAY_MS = 24 * 60 * 60 * 1000;

async function main() {
  const apply = process.argv.includes("--apply");
  const rows = await db.select().from(pantryItems);
  const items = rows.map((r) => ({
    row: r,
    category: (isPantryCategory(r.category) ? r.category : inferCategory(r.canonicalName)) as PantryCategory,
  }));
  console.log(`${rows.length} kitchen items`);

  const days = new Map<string, number>();
  for (let i = 0; i < items.length; i += BATCH) {
    const batch = items.slice(i, i + BATCH).map((it) => ({ name: it.row.canonicalName, category: it.category }));
    for (const [k, v] of await estimateShelfLives(batch)) days.set(k, v.days);
  }

  const now = Date.now();
  const left = (d: Date | null) => (d ? Math.round((d.getTime() - now) / DAY_MS) : null);
  const changes = items
    .map(({ row, category }) => {
      const shelf = days.get(shelfLifeKey(row.canonicalName, category));
      if (shelf == null) return null;
      const next = addDays(row.addedAt, shelf);
      const before = row.estimatedExpiry;
      if (before && Math.abs(before.getTime() - next.getTime()) < DAY_MS / 2) return null;
      return { row, category, shelf, next, beforeLeft: left(before), afterLeft: left(next) };
    })
    .filter((c): c is NonNullable<typeof c> => c !== null);

  console.log(`\n${changes.length} would change (days left: before → after):`);
  for (const c of changes.slice(0, 80)) {
    console.log(`  ${c.row.canonicalName} (${c.category}, ${c.shelf}-day shelf life): ${c.beforeLeft ?? "none"} → ${c.afterLeft}`);
  }
  if (changes.length > 80) console.log(`  ...and ${changes.length - 80} more`);

  if (!apply) {
    console.log("\nDry run: nothing changed. Add --apply to write these dates.");
    return;
  }
  for (const c of changes) {
    await db
      .update(pantryItems)
      .set({ estimatedExpiry: c.next, status: computeStatus(c.next) })
      .where(eq(pantryItems.id, c.row.id));
  }
  console.log(`\nUpdated ${changes.length} items.`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
