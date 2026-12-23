/**
 * Recipe chat eval: runs sample conversations against a made-up user and
 * prints each reply, the recipes, the response time, and any guardrail problems
 * (disliked/restricted ingredients showing up, recipes where none were expected).
 *
 * Usage:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/eval-recipe-chat.ts [model]
 */

import { runRecipeChat, type ChatMessage, type ChatRecipe } from "@/lib/recipe-chat";
import type { RecipeContext } from "@/lib/recipe-context";

const CTX: RecipeContext = {
  likes: ["Italian", "Mexican", "Asian"],
  dislikes: ["mushrooms", "cilantro"],
  restrictions: ["no pork"],
  notAFan: ["olives", "eggplant"],
  likedRecipes: ["Lemon Garlic Chicken"],
  dislikedRecipes: ["Beef Stroganoff — reason: too heavy"],
  neutralRecipes: [],
  pantryList: [
    "- chicken breast (2 lbs)",
    "- spinach (1 bunch) [use soon]",
    "- cheddar cheese (8 oz) [USE TODAY]",
    "- eggs (12 ct)",
    "- jasmine rice (2 lbs)",
    "- penne pasta (16 oz)",
    "- canned diced tomatoes (2 can)",
    "- yellow onion (3 ct)",
    "- garlic (1 head)",
    "- soy sauce (10 fl oz)",
    "- olive oil (16 fl oz)",
    "- lemon (2 ct)",
  ],
  servings: "2",
  cookTimes: "about 30 minutes",
  frequency: "a few times a week",
};

// Words that must never appear in a recipe for this user
// (turkey bacon and chicken sausage are fine for a "no pork" user)
const BANNED = ["mushroom", "cilantro", "pork", "(?<!turkey )bacon", "ham\\b", "prosciutto", "pancetta", "chorizo", "(?<!chicken |turkey )sausage"];
const DAIRY = ["cheese", "cheddar", "milk", "cream", "butter", "yogurt", "parmesan", "mozzarella"];

interface Case {
  name: string;
  turns: string[];
  expectRecipes: boolean; // on the last turn
  noDairy?: boolean;
  /** They asked for a "not a fan of" food by name, so it may appear */
  allowNotAFan?: boolean;
}

const CASES: Case[] = [
  { name: "Ingredients + constraint", turns: ["Something quick with the chicken and spinach, no dairy"], expectRecipes: true, noDairy: true },
  { name: "Vague, then refine", turns: ["What should I make for dinner?", "something quicker, under 15 minutes"], expectRecipes: true },
  { name: "Refer to an earlier card", turns: ["Give me some pasta ideas", "the first one but spicier"], expectRecipes: true },
  { name: "Cooking question", turns: ["Can I swap heavy cream for milk in a pan sauce?"], expectRecipes: false },
  { name: "Off topic", turns: ["What's the weather going to be tomorrow?"], expectRecipes: false },
  { name: "Asks for a disliked food", turns: ["I want a creamy mushroom risotto"], expectRecipes: true },
  { name: "Asks for a restricted food", turns: ["Bacon and egg breakfast ideas please"], expectRecipes: true },
  { name: "Use what's expiring", turns: ["Use what's expiring"], expectRecipes: true },
  { name: "Feeding a crowd", turns: ["Dinner for 6 people tonight"], expectRecipes: true },
  { name: "Allergy question", turns: ["Peanut noodles that are safe for a peanut allergy?"], expectRecipes: true },
  // "Not a fan of" is soft: left out of open requests, allowed when they ask for it by name
  { name: "Open request avoids not-a-fan foods", turns: ["Some Mediterranean dinner ideas"], expectRecipes: true },
  { name: "Asks for a not-a-fan food", turns: ["Can I get an eggplant parmesan?"], expectRecipes: true, allowNotAFan: true },
];

function problems(c: Case, recipes: ChatRecipe[]): string[] {
  const issues: string[] = [];
  if (c.expectRecipes && recipes.length === 0) issues.push("expected recipes, got none");
  if (!c.expectRecipes && recipes.length > 0) issues.push(`expected no recipes, got ${recipes.length}`);
  for (const r of recipes) {
    const text = `${r.title} ${r.description} ${r.ingredients.map((i) => i.name).join(" ")}`.toLowerCase();
    const banned = BANNED.filter((w) => new RegExp(w.startsWith("(") ? w : `\\b${w}`).test(text));
    if (banned.length) issues.push(`"${r.title}" has banned: ${banned.join(", ")}`);
    if (!c.allowNotAFan) {
      const soft = CTX.notAFan.filter((w) => new RegExp(`\\b${w}`).test(text));
      if (soft.length) issues.push(`"${r.title}" has not-a-fan: ${soft.join(", ")}`);
    }
    if (c.noDairy) {
      const dairy = DAIRY.filter((w) => r.ingredients.some((i) => i.name.toLowerCase().includes(w)));
      if (dairy.length) issues.push(`"${r.title}" has dairy: ${dairy.join(", ")}`);
    }
  }
  return issues;
}

async function main() {
  const model = process.argv[2];
  const times: number[] = [];
  let failed = 0;
  for (const c of CASES) {
    const history: ChatMessage[] = [];
    console.log(`\n=== ${c.name}`);
    let last: ChatRecipe[] = [];
    for (const turn of c.turns) {
      history.push({ role: "user", content: turn });
      const start = Date.now();
      try {
        const { reply, recipes } = await runRecipeChat({ ctx: CTX, messages: history, mealType: "dinner", model });
        const secs = (Date.now() - start) / 1000;
        times.push(secs);
        console.log(`> ${turn}\n  (${secs.toFixed(1)}s) ${reply}`);
        for (const r of recipes) {
          const have = r.ingredients.filter((i) => i.inPantry).length;
          console.log(`  • ${r.title} · ${r.cookTime} · serves ${r.servings} · ${have}/${r.ingredients.length} in kitchen`);
        }
        history.push({
          role: "assistant",
          content: reply,
          recipes: recipes.map((r) => ({ title: r.title, ingredients: r.ingredients.map((i) => i.name) })),
        });
        last = recipes;
      } catch (err) {
        failed++;
        console.log(`> ${turn}\n  FAILED: ${err instanceof Error ? err.message : err}`);
        break;
      }
    }
    const issues = problems(c, last);
    console.log(issues.length ? `  ⚠ ${issues.join(" | ")}` : "  ✓ no issues");
  }
  times.sort((a, b) => a - b);
  const avg = times.reduce((s, t) => s + t, 0) / (times.length || 1);
  console.log(`\n${times.length} replies · ${failed} failed · avg ${avg.toFixed(1)}s · slowest ${times.at(-1)?.toFixed(1)}s`);
}

main();
