/**
 * Cooking steps eval: writes steps for a few sample recipes with the real prompt (lib/recipe-steps.ts)
 * and prints them, flagging steps that only name a task ("Cook the rice.") instead of saying how.
 *
 * Usage:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/eval-steps.ts [model]
 */

import { getOpenAI, RECIPE_MODEL } from "@/lib/openai";
import { buildStepsPrompt, type StepsRecipe } from "@/lib/recipe-steps";

const RECIPES: StepsRecipe[] = [
  {
    title: "Chicken fried rice",
    description: "Weeknight fried rice with chicken, egg and peas.",
    cookTime: "30 min",
    servings: 2,
    ingredients: ["- 1 cup jasmine rice", "- 1 lbs chicken breast", "- 2 ct eggs", "- 1 cup frozen peas", "- 3 tbsp soy sauce", "- 2 clove garlic", "- 2 ct green onion"],
  },
  {
    title: "Lemon garlic salmon with roasted broccoli",
    description: "Sheet-pan salmon and broccoli with a lemony butter.",
    cookTime: "25 min",
    servings: 2,
    ingredients: ["- 2 ct salmon fillet", "- 1 head broccoli", "- 1 ct lemon", "- 2 tbsp butter", "- 3 clove garlic", "- 2 tbsp olive oil"],
  },
  {
    title: "Spaghetti aglio e olio",
    description: "Garlic and olive oil pasta with chili flakes and parsley.",
    cookTime: "20 min",
    servings: 2,
    ingredients: ["- 8 oz spaghetti", "- 6 clove garlic", "- 0.25 cup olive oil", "- 1 tsp red pepper flakes", "- 1 bunch parsley"],
  },
];

/** A step this short with no time, heat or doneness cue is probably just naming a task */
function vague(step: string): boolean {
  const words = step.split(/\s+/).length;
  const cue = /\b(\d|minute|second|heat|until|°F|boil|simmer|golden|soft|crisp|tender)\b/i.test(step);
  return words < 10 && !cue;
}

async function main() {
  const model = process.argv[2] ?? RECIPE_MODEL;
  let flagged = 0;
  for (const recipe of RECIPES) {
    const started = Date.now();
    const completion = await getOpenAI().chat.completions.create({
      model,
      messages: [{ role: "user", content: buildStepsPrompt(recipe, []) }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "recipe_steps",
          strict: true,
          schema: {
            type: "object",
            properties: { instructions: { type: "array", items: { type: "string" } } },
            required: ["instructions"],
            additionalProperties: false,
          },
        },
      },
      reasoning_effort: "low",
      max_completion_tokens: 5000,
    });
    const steps = (JSON.parse(completion.choices[0]?.message?.content ?? "{}").instructions ?? []) as string[];
    console.log(`\n${recipe.title} (${((Date.now() - started) / 1000).toFixed(1)}s, ${steps.length} steps)`);
    steps.forEach((s, i) => {
      const bad = vague(s);
      if (bad) flagged++;
      console.log(`  ${i + 1}. ${s}${bad ? "   ⚠ vague" : ""}`);
    });
  }
  console.log(`\n${flagged} vague step${flagged === 1 ? "" : "s"}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
