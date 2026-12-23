/**
 * The prompt for a recipe's cooking steps, used by /api/recipes/details (and scripts/eval-steps.ts).
 * Steps should teach, not just name a task: "cook the rice" becomes how to cook the rice.
 */

import { DIET_RULES, SAFETY_RULES } from "@/lib/recipe-context";

export interface StepsRecipe {
  title: string;
  description: string;
  cookTime: string;
  servings: number;
  /** One line per ingredient, e.g. "- 1 cup jasmine rice" */
  ingredients: string[];
}

/** How steps must be written. Changing this changes the prompt, so saved steps (KV) refresh on their own. */
export const STEP_RULES = `RULES:
- 5 to 12 steps, in the order you'd actually do them. Each step is 1 to 3 sentences.
- Write for someone who hasn't made this before. Never just name a task ("cook the rice", "make the sauce",
  "prepare the vegetables"): say how to do it.
  BAD: "Cook the rice."
  GOOD: "Rinse 1 cup rice until the water runs clear. Add it to a small pot with 1½ cups water and a pinch of salt, bring to a boil, then cover and simmer on low for 15 minutes. Turn off the heat and leave it covered for 5 minutes."
- Say how much of each ingredient goes in at that step, the pan or pot to use, the heat level, and how long.
- Say what "done" looks, smells or feels like ("until the onion is soft and golden, about 8 minutes",
  "until the edges are crisp and it releases easily from the pan").
- For meat, fish and eggs, give the safe internal temperature (chicken 165°F, ground beef 160°F, pork 145°F, fish 145°F).
- Put prep (chopping, measuring) where it's needed, and say how to cut things ("dice the onion into ½-inch pieces").
- Run things in parallel when that's how a cook would do it ("while the rice simmers, ...").
- Use only the ingredients listed, plus basics like salt, pepper, oil, and water.
- Fit the stated cook time.
- Plain text, no numbering or bullet characters (the app numbers the steps), no markdown.`;

export function buildStepsPrompt(recipe: StepsRecipe, avoid: string[]): string {
  return `Write clear, step-by-step cooking instructions for this home recipe.

RECIPE: ${recipe.title}
${recipe.description}
Cook time: ${recipe.cookTime || "not specified"} · Serves ${recipe.servings}

INGREDIENTS:
${recipe.ingredients.join("\n")}

${STEP_RULES}
${avoid.length > 0 ? `\nTHEY NEVER EAT / DIETARY RESTRICTIONS: ${avoid.join(", ")}\n\n${DIET_RULES}\n` : ""}
${SAFETY_RULES}`;
}
