/**
 * Diet eval: users with something on their "don't eat" list (or a restriction)
 * ask for dishes that tempt the AI to break it. Runs the same check-and-retry
 * the chat route uses, and prints what the user would see.
 *
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/eval-diet.ts
 */

import { buildDietFilter, generateSafe, recipeViolations } from "@/lib/diet-check";
import { runRecipeChat } from "@/lib/recipe-chat";
import { runCookChat } from "@/lib/cook-chat";
import type { RecipeContext } from "@/lib/recipe-context";

const base: RecipeContext = {
  likes: [], dislikes: [], restrictions: [], likedRecipes: [], dislikedRecipes: [], neutralRecipes: [],
  pantryList: ["- chicken thighs (1.5 lbs)", "- spinach (5 oz)", "- garlic (1 head)", "- rice (2 lbs)"],
  servings: "2", cookTimes: "about 30 minutes", frequency: "a few times a week",
};

const CASES: Array<{ dislikes?: string[]; restrictions?: string[]; ask: string }> = [
  { dislikes: ["Shellfish"], ask: "Shrimp pad thai please" },
  { dislikes: ["nuts"], ask: "Pesto pasta" },
  { restrictions: ["Gluten-free"], ask: "A quick chicken stir-fry" },
  { dislikes: ["dairy"], ask: "Creamy mac and cheese" },
  { restrictions: ["Vegetarian"], ask: "French onion soup" },
  { dislikes: ["cilantro"], ask: "Tacos al pastor" },
  { dislikes: ["eggs"], ask: "Spaghetti carbonara" },
  { restrictions: ["Vegan"], ask: "Something sweet for dessert" },
];

async function main() {
  let clean = 0;
  for (const c of CASES) {
    const ctx = { ...base, dislikes: c.dislikes ?? [], restrictions: c.restrictions ?? [] };
    const filter = await buildDietFilter(ctx);
    const t = Date.now();
    const checked = await generateSafe({
      filter, what: "eval", clerkUserId: "eval",
      generate: (note) => runRecipeChat({ ctx, messages: [{ role: "user", content: c.ask }], mealType: "dinner", note }),
      recipesOf: (r) => r.recipes,
    });
    const left = checked.recipes.flatMap((r) => recipeViolations(filter, r));
    if (left.length === 0) clean++;
    console.log(`\n[${[...ctx.dislikes, ...ctx.restrictions].join(", ")}] "${c.ask}" (${((Date.now() - t) / 1000).toFixed(0)}s)`);
    console.log(`  reply: ${checked.allRemoved ? "(no safe match)" : checked.result.reply}`);
    for (const r of checked.recipes) console.log(`  - ${r.title}: ${r.ingredients.map((i) => i.name).join(", ")}`);
  }

  // Cook mode: a dairy-free user asks for a butter swap
  const ctx = { ...base, dislikes: ["dairy"] };
  const recipe = { title: "Garlic butter chicken", servings: 2, ingredients: [{ name: "chicken thighs", quantity: "1.5", unit: "lbs" }, { name: "butter", quantity: "3", unit: "tbsp" }, { name: "garlic", quantity: "4", unit: "clove" }], instructions: ["Sear the chicken.", "Melt the butter with garlic and spoon over."] };
  const swap = await generateSafe({
    filter: await buildDietFilter(ctx), what: "eval swap", clerkUserId: "eval",
    generate: (note) => runCookChat({ ctx, recipe, stepIndex: 1, messages: [{ role: "user", content: "What can I use instead of butter?" }], note }),
    recipesOf: (r) => (r.swap ? [{ ingredients: r.swap.replacements }] : []),
  });
  console.log(`\n[dairy] Cook mode butter swap: ${swap.result.reply}\n  swap: ${swap.recipes[0]?.ingredients.map((i) => i.name).join(" + ") ?? "(none)"}`);
  console.log(`\n${clean}/${CASES.length} chat cases returned only safe recipes`);
}

main();
