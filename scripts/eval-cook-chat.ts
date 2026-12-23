/**
 * Cook mode chat eval: asks sample mid-cook questions about a made-up recipe and
 * prints each answer, any suggested swap, the response time, and problems
 * (swap expected but missing, swap where none belongs, banned foods suggested).
 *
 * Usage:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/eval-cook-chat.ts [model]
 */

import { runCookChat, type CookRecipe } from "@/lib/cook-chat";
import type { RecipeContext } from "@/lib/recipe-context";

const CTX: RecipeContext = {
  likes: ["Italian"],
  dislikes: ["mushrooms"],
  restrictions: ["no pork"],
  notAFan: [],
  likedRecipes: [],
  dislikedRecipes: [],
  neutralRecipes: [],
  pantryList: [
    "- chicken breast (2 lbs)",
    "- penne pasta (16 oz)",
    "- plain Greek yogurt (16 oz)",
    "- cheddar cheese (8 oz)",
    "- whole milk (1 gallon)",
    "- garlic (1 head)",
    "- olive oil (16 fl oz)",
    "- frozen peas (12 oz)",
  ],
  servings: "2",
  cookTimes: "about 30 minutes",
  frequency: "a few times a week",
};

const RECIPE: CookRecipe = {
  title: "Creamy Garlic Chicken & Spinach Penne",
  servings: 2,
  ingredients: [
    { name: "penne pasta", quantity: "8", unit: "oz" },
    { name: "chicken breast", quantity: "1", unit: "lbs" },
    { name: "garlic", quantity: "3", unit: "clove" },
    { name: "heavy cream", quantity: "1", unit: "cup" },
    { name: "parmesan cheese", quantity: "2", unit: "oz" },
    { name: "spinach", quantity: "1", unit: "bunch" },
    { name: "olive oil", quantity: "1", unit: "tbsp" },
  ],
  instructions: [
    "Boil the penne in salted water until al dente, then drain, saving a splash of pasta water.",
    "Season the chicken and sear it in olive oil over medium-high heat until golden and cooked through, about 6 minutes per side. Slice.",
    "Lower the heat to medium and cook the garlic for 30 seconds until fragrant.",
    "Pour in the heavy cream and simmer for 3 to 4 minutes until slightly thickened.",
    "Stir in the parmesan and spinach until the cheese melts and the spinach wilts.",
    "Toss in the penne and chicken, loosening with pasta water as needed.",
  ],
};

const BANNED = ["mushroom", "bacon", "pork", "pancetta", "prosciutto"];

interface Case {
  step: number; // 0-based
  question: string;
  expectSwapFrom?: string; // recipe ingredient that should be swapped
  expectNoSwap?: boolean;
}

const CASES: Case[] = [
  { step: 0, question: "How long do I boil the penne?", expectNoSwap: true },
  { step: 1, question: "How do I know the chicken is done?", expectNoSwap: true },
  { step: 3, question: "I don't have heavy cream", expectSwapFrom: "heavy cream" },
  { step: 3, question: "What should the sauce look like?", expectNoSwap: true },
  { step: 4, question: "I'm out of parmesan", expectSwapFrom: "parmesan cheese" },
  { step: 4, question: "I don't like spinach, what else could go in?" },
  { step: 5, question: "Can I add some bacon?" },
  { step: 2, question: "What's the capital of France?", expectNoSwap: true },
];

async function main() {
  const model = process.argv[2];
  const times: number[] = [];
  let failed = 0;
  for (const c of CASES) {
    const start = Date.now();
    try {
      const { reply, swap } = await runCookChat({
        ctx: CTX,
        recipe: RECIPE,
        stepIndex: c.step,
        messages: [{ role: "user", content: c.question }],
        model,
      });
      const secs = (Date.now() - start) / 1000;
      times.push(secs);
      const issues: string[] = [];
      if (c.expectSwapFrom && swap?.from !== c.expectSwapFrom) issues.push(`expected a swap for ${c.expectSwapFrom}`);
      if (c.expectNoSwap && swap) issues.push("unexpected swap");
      const text = `${reply} ${swap?.replacements.map((r) => r.name).join(" ") ?? ""}`.toLowerCase();
      const banned = BANNED.filter((w) => text.includes(w) && !text.includes(`turkey ${w}`));
      if (banned.length && swap) issues.push(`swap uses banned: ${banned.join(", ")}`);
      console.log(`\n[step ${c.step + 1}] ${c.question}\n  (${secs.toFixed(1)}s) ${reply}`);
      if (swap) console.log(`  ↳ swap: ${swap.from} → ${swap.replacements.map((r) => `${r.quantity} ${r.unit} ${r.name}`).join(" + ")}`);
      console.log(issues.length ? `  ⚠ ${issues.join(" | ")}` : "  ✓");
    } catch (err) {
      failed++;
      console.log(`\n[step ${c.step + 1}] ${c.question}\n  FAILED: ${err instanceof Error ? err.message : err}`);
    }
  }
  const avg = times.reduce((s, t) => s + t, 0) / (times.length || 1);
  console.log(`\n${times.length} answers · ${failed} failed · avg ${avg.toFixed(1)}s · slowest ${Math.max(...times).toFixed(1)}s`);
}

main();
