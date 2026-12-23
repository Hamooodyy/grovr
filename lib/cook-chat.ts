/**
 * The AI side of the Cook mode chat: answers questions while someone is cooking
 * a specific recipe, knowing which step they're on and what's in their kitchen.
 * Can suggest one ingredient swap, which the app offers as a "Use this" button.
 * Used by /api/recipes/cook-chat and scripts/eval-cook-chat.ts.
 */

import { cachedRules, getOpenAI, logCacheUse, PROMPT_CACHE_KEYS, RECIPE_MODEL } from "@/lib/openai";
import { DIET_RULES, SAFETY_RULES, type RecipeContext } from "@/lib/recipe-context";
import type { ChatMessage } from "@/lib/recipe-chat";

const UNITS = [
  "ct", "oz", "lbs", "g", "tsp", "tbsp", "cup", "fl oz", "pint", "quart", "gallon",
  "mL", "L", "clove", "slice", "can", "stick", "head", "sprig", "dozen", "bunch",
];

export interface CookRecipe {
  title: string;
  servings: number;
  ingredients: Array<{ name: string; quantity: string; unit: string }>;
  instructions: string[];
}

export interface CookSwapItem {
  name: string;
  quantity: string;
  unit: string;
}

export interface CookSwap {
  /** The recipe ingredient being replaced, exactly as named in the recipe */
  from: string;
  /** What replaces it: usually one item, sometimes two (e.g. milk + Greek yogurt for cream) */
  replacements: CookSwapItem[];
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    swaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          from: { type: "string" },
          name: { type: "string" },
          quantity: { type: "string" },
          unit: { type: "string", enum: UNITS },
        },
        required: ["from", "name", "quantity", "unit"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "swaps"],
  additionalProperties: false,
};

/**
 * The fixed part of the Cook mode prompt: the same for every user, so OpenAI can cache it.
 * The recipe and their kitchen follow (buildCookContext), then the conversation, then the step they're on.
 */
const COOK_RULES = `You're Grovr, helping someone who is cooking right now, hands busy, glancing at their phone.
The recipe, their kitchen, and the step they're on come in later messages.

HOW TO ANSWER:
- "reply" is 1-3 short sentences of plain text. No lists, no markdown. Answer about the step they're on unless they ask about another.
- Be concrete: heat level, times, and what to look, smell, or feel for ("golden edges, and the center springs back when pressed").
- For doneness of meat, fish, or eggs, give the safe internal temperature when it matters (chicken 165°F, ground beef 160°F, pork 145°F, fish 145°F).
- Substitutions: suggest something from their kitchen first, with the amount to use and any change in method. If nothing in their kitchen works, suggest a common store item.
- When you suggest replacing a recipe ingredient, also add it to "swaps": "from" is the recipe ingredient's name exactly as written in the recipe, plus the replacement's name, quantity, and unit. If the replacement is a combination of two items, add one entry for each, both with the same "from". Only replace one recipe ingredient per answer. Leave "swaps" empty for any other question.
- If they say they don't have or don't like an ingredient that can simply be left out, say so and leave "swaps" empty.
- Never suggest foods they never eat or anything that breaks their restrictions. If they ask to add one, start by saying no and why ("Skip the bacon, since you don't eat pork"), never "You can". Never promise something is safe for an allergy; tell them to check labels.
- Stick to cooking. For anything else, say briefly that you can only help with the cooking.
- Sound like a friend in the kitchen: no "Absolutely", "Great question", or "Certainly", and no em dashes.

${DIET_RULES}

${SAFETY_RULES}`;

/** The recipe and their kitchen; stays the same for the whole cook, so follow-up questions reuse the cache. */
function buildCookContext(ctx: RecipeContext, recipe: CookRecipe): string {
  const steps = recipe.instructions.map((s, i) => `${i + 1}. ${s}`).join("\n");
  const ingredients = recipe.ingredients.map((i) => `- ${i.quantity} ${i.unit} ${i.name}`).join("\n");

  return `THE RECIPE: ${recipe.title} (making ${recipe.servings} servings)
Ingredients:
${ingredients}

Steps:
${steps}

THEIR KITCHEN (what they have):
${ctx.pantryList.length > 0 ? ctx.pantryList.join("\n") : "(nothing recorded)"}
${ctx.dislikes.length > 0 ? `Foods they never eat, e.g. allergies (never suggest): ${ctx.dislikes.join(", ")}` : ""}
${ctx.restrictions.length > 0 ? `Dietary restrictions (always follow): ${ctx.restrictions.join(", ")}` : ""}
${ctx.notAFan.length > 0 ? `Not a fan of (don't suggest these as swaps unless they ask): ${ctx.notAFan.join(", ")}` : ""}`;
}

/** Sent last, so moving to another step doesn't change the cached start of the prompt. */
function stepNote(recipe: CookRecipe, stepIndex: number): string {
  const step = recipe.instructions[stepIndex];
  return step ? `They are on step ${stepIndex + 1}: ${step}` : "They haven't started the steps yet.";
}

/** Runs one Cook mode chat turn. Throws if the AI call fails or returns nothing usable. */
export async function runCookChat(params: {
  ctx: RecipeContext;
  recipe: CookRecipe;
  stepIndex: number;
  messages: ChatMessage[];
  model?: string;
  /** Extra instruction after the conversation, e.g. a diet retry note */
  note?: string;
}): Promise<{ reply: string; swap: CookSwap | null }> {
  const completion = await getOpenAI().chat.completions.create({
    model: params.model ?? RECIPE_MODEL,
    messages: [
      cachedRules(COOK_RULES),
      { role: "system", content: buildCookContext(params.ctx, params.recipe) },
      ...params.messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "system", content: stepNote(params.recipe, params.stepIndex) },
      ...(params.note ? [{ role: "system" as const, content: params.note }] : []),
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "cook_chat", strict: true, schema: RESPONSE_SCHEMA },
    },
    reasoning_effort: "low",
    max_completion_tokens: 3000,
    prompt_cache_key: PROMPT_CACHE_KEYS.cookChat,
  });
  logCacheUse("cook chat", completion.usage);

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("No response from AI");
  const parsed = JSON.parse(content) as { reply?: unknown; swaps?: unknown };
  const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
  if (!reply) throw new Error("Empty AI response");

  // Only keep a swap that replaces an ingredient actually in the recipe (one ingredient, up to 2 replacements)
  const entries = Array.isArray(parsed.swaps)
    ? (parsed.swaps as Array<CookSwapItem & { from: string }>).filter((e) => e && typeof e.from === "string" && e.name)
    : [];
  const known = entries[0]
    ? params.recipe.ingredients.find((i) => i.name.toLowerCase() === entries[0].from.toLowerCase())
    : undefined;
  const swap: CookSwap | null = known
    ? {
        from: known.name,
        replacements: entries
          .filter((e) => e.from.toLowerCase() === known.name.toLowerCase())
          .slice(0, 2)
          .map(({ name, quantity, unit }) => ({ name, quantity, unit })),
      }
    : null;
  return { reply, swap };
}
