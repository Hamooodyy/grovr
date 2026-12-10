/**
 * Finds kitchen and shopping list items that aren't food (saved before the
 * food check existed) and, with --apply, deletes them.
 *
 * Dry run (lists what would be removed, changes nothing):
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/cleanup-non-food.ts
 * Delete:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/cleanup-non-food.ts --apply
 *
 * Uses the same check as the app (lib/food-check.ts), so its answers are cached
 * for the app too.
 */

import { inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { pantryItems, shoppingListItems } from "@/lib/db/schema";
import { checkFoodNames, normalizeItemName } from "@/lib/food-check";

const BATCH = 40;

async function main() {
  const apply = process.argv.includes("--apply");

  const pantry = await db.select({ id: pantryItems.id, name: pantryItems.name }).from(pantryItems);
  const list = await db.select({ id: shoppingListItems.id, name: shoppingListItems.name }).from(shoppingListItems);

  const names = [...new Set([...pantry, ...list].map((r) => normalizeItemName(r.name)).filter(Boolean))];
  console.log(`Checking ${names.length} distinct names (${pantry.length} kitchen rows, ${list.length} list rows)...`);

  const blocked = new Set<string>();
  for (let i = 0; i < names.length; i += BATCH) {
    const answers = await checkFoodNames(names.slice(i, i + BATCH));
    for (const [name, food] of answers) if (!food) blocked.add(name);
  }

  const pantryHits = pantry.filter((r) => blocked.has(normalizeItemName(r.name)));
  const listHits = list.filter((r) => blocked.has(normalizeItemName(r.name)));

  console.log(`\nNot food (${blocked.size} names):`);
  for (const name of [...blocked].sort()) {
    const k = pantryHits.filter((r) => normalizeItemName(r.name) === name).length;
    const l = listHits.filter((r) => normalizeItemName(r.name) === name).length;
    console.log(`  ${name.padEnd(40)} kitchen: ${k}  list: ${l}`);
  }
  console.log(`\nTotal: ${pantryHits.length} kitchen rows, ${listHits.length} list rows`);

  if (!apply) {
    console.log("\nDry run: nothing deleted. Re-run with --apply to delete these rows.");
    return;
  }
  if (pantryHits.length) await db.delete(pantryItems).where(inArray(pantryItems.id, pantryHits.map((r) => r.id)));
  if (listHits.length) await db.delete(shoppingListItems).where(inArray(shoppingListItems.id, listHits.map((r) => r.id)));
  console.log(`\nDeleted ${pantryHits.length} kitchen rows and ${listHits.length} list rows.`);
}

main().then(() => process.exit(0), (err) => {
  console.error(err);
  process.exit(1);
});
