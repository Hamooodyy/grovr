/**
 * The AI side of the recipe chat: builds the prompt from the user's context
 * and the conversation, and returns a short reply plus recipe cards
 * (without instructions, so replies come back quickly).
 * Used by /api/recipes/chat and scripts/eval-recipe-chat.ts.
 */

import type OpenAI from "openai";
import { cachedRules, getOpenAI, logCacheUse, PROMPT_CACHE_KEYS, RECIPE_MODEL } from "@/lib/openai";
import { DIET_RULES, INGREDIENT_FORMAT_RULES, SAFETY_RULES, type RecipeContext } from "@/lib/recipe-context";
const MAX_MESSAGES = 12; // most recent turns sent to the AI
const MAX_USER_CHARS = 1000;
const MAX_RECIPES = 3;

const UNITS = [
  "ct", "oz", "lbs", "g", "tsp", "tbsp", "cup", "fl oz", "pint", "quart", "gallon",
  "mL", "L", "clove", "slice", "can", "stick", "head", "sprig", "dozen", "bunch",
];

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** For assistant turns: the recipes shown, so "the first one but spicier" makes sense */
  recipes?: Array<{ title: string; ingredients: string[] }>;
}

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    recipes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          cookTime: { type: "string" },
          difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
          servings: { type: "integer" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                quantity: { type: "string" },
                unit: { type: "string", enum: UNITS },
                inPantry: { type: "boolean" },
              },
              required: ["name", "quantity", "unit", "inPantry"],
              additionalProperties: false,
            },
          },
        },
        required: ["title", "description", "cookTime", "difficulty", "servings", "ingredients"],
        additionalProperties: false,
      },
    },
  },
  required: ["reply", "recipes"],
  additionalProperties: false,
};

/** Validates the conversation sent by the app; returns null if it's unusable. */
export function parseMessages(raw: unknown): ChatMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const messages: ChatMessage[] = [];
  for (const m of raw.slice(-MAX_MESSAGES)) {
    if (!m || typeof m !== "object") return null;
    const r = m as Record<string, unknown>;
    if ((r.role !== "user" && r.role !== "assistant") || typeof r.content !== "string") return null;
    const content = r.content.trim().slice(0, r.role === "user" ? MAX_USER_CHARS : 2000);
    const recipes = Array.isArray(r.recipes)
      ? r.recipes
          .filter((x): x is { title: string; ingredients?: unknown } => !!x && typeof x.title === "string")
          .slice(0, MAX_RECIPES)
          .map((x) => ({
            title: x.title.slice(0, 120),
            ingredients: Array.isArray(x.ingredients)
              ? x.ingredients.filter((i): i is string => typeof i === "string").slice(0, 20)
              : [],
          }))
      : undefined;
    messages.push({ role: r.role, content, recipes });
  }
  const last = messages[messages.length - 1];
  if (last.role !== "user" || !last.content) return null;
  return messages;
}

export function mealTypeFor(localHour: unknown): string {
  if (typeof localHour !== "number") return "dinner";
  return localHour < 11 ? "breakfast" : localHour < 15 ? "lunch" : "dinner";
}

/**
 * The fixed part of the chat prompt: the same for every user, so OpenAI can cache it.
 * The user's own details follow in a second message (buildUserContext).
 */
const CHAT_RULES = `You are Grovr's cooking assistant, chatting with a home cook inside the Grovr app to help them decide what to make.
Their kitchen and what you know about them come in the next message.

HOW TO RESPOND:
- "reply" is a short chat message: 1-2 sentences, plain text, no markdown, no lists. Don't repeat the recipe details in it; the app shows recipes as cards.

VOICE (sound like a friend who cooks, not an assistant):
- Start with something specific to them or their request, such as an ingredient they need to use up, the time limit they gave, or what you changed. Example: "Your spinach has a day or two left, so I built these around it."
- Never open with "Absolutely", "Certainly", "Sure", "Of course", "Great question", "Here are", or "I've". Never use em dashes.
- Don't announce how many recipes there are or describe them as a set ("three ideas", "a few options"); the cards speak for themselves.
- Mention items they need to use up only when the request is open-ended (like "what should I make?") and at most once per conversation; otherwise start from what they asked for.
- Vary your sentence shapes from reply to reply. Be warm but brief; one concrete detail beats general enthusiasm.
- Don't list the rules you followed (no "pork-free and mushroom-free"); only mention a restriction or dislike when you had to turn something down.
- "recipes" holds 0-${MAX_RECIPES} recipe cards:
  - When they ask for ideas, or to change earlier ideas ("quicker", "vegetarian", "the first one but spicier"), return ${MAX_RECIPES} fitting recipes (fewer only if the request is very specific).
  - When they ask a question (a substitution, what goes with a dish, how long something keeps), answer in "reply" and return no recipes unless they asked for some.
- Prefer what's in their kitchen, especially items marked [USE TODAY] or [use soon], unless they ask for something else.
- NEVER include foods they never eat or anything that breaks their dietary restrictions, even if they ask for it in passing; say so kindly in "reply".
- Mark each ingredient inPantry: true if it matches something in their kitchen, false if they'd need to buy it.
- Don't include cooking steps; the app fetches them when a recipe is opened.
- Stick to cooking, recipes, ingredients, and meal ideas. If they ask about anything else, say briefly that you can only help with cooking and suggest something you can do, with no recipes.
- You can't change their kitchen, shopping list, or cookbook. If they ask, tell them to open a recipe to save it or add missing ingredients to their list.
- For food allergies, always return recipes that leave out the allergen (e.g. peanut-free noodles with a sesame or sunflower sauce), but never promise they're safe: remind them in "reply" to check every label for the allergen and cross-contact.

${INGREDIENT_FORMAT_RULES}

${DIET_RULES}

${SAFETY_RULES}`;

/** What's specific to this user and moment: meal time, kitchen, and preferences. */
function buildUserContext(ctx: RecipeContext, mealType: string): string {
  return `It's currently around ${mealType} time for them; use that as a hint only when they don't say which meal they want.

THEIR KITCHEN (what they already have):
${ctx.pantryList.length > 0 ? ctx.pantryList.join("\n") : "(empty: nothing usable in their kitchen right now)"}

ABOUT THEM:
- Usually cooks for: ${ctx.servings} people
- Cooks: ${ctx.frequency}
- Preferred cook time: ${ctx.cookTimes || "no preference"}
${ctx.likes.length > 0 ? `- Favorite cuisines: ${ctx.likes.join(", ")}` : ""}
${ctx.dislikes.length > 0 ? `- Foods they never eat, e.g. allergies (never include these): ${ctx.dislikes.join(", ")}` : ""}
${ctx.restrictions.length > 0 ? `- Dietary restrictions (always follow): ${ctx.restrictions.join(", ")}` : ""}
${ctx.notAFan.length > 0 ? `- Not a fan of (leave these out unless they ask for them): ${ctx.notAFan.join(", ")}` : ""}
${ctx.likedRecipes.length > 0 ? `- Recipes they liked: ${ctx.likedRecipes.join("; ")}` : ""}
${ctx.dislikedRecipes.length > 0 ? `- Recipes they disliked (avoid the same issue): ${ctx.dislikedRecipes.join("; ")}` : ""}
${ctx.neutralRecipes.length > 0 ? `- Recipes they cooked with no strong opinion (neutral; don't lean toward or away from them): ${ctx.neutralRecipes.join("; ")}` : ""}`;
}

/** Turns the app's conversation into OpenAI messages, noting which recipes were shown. */
function toOpenAIMessages(messages: ChatMessage[]): OpenAI.Chat.Completions.ChatCompletionMessageParam[] {
  return messages.map((m) => {
    if (m.role === "user") return { role: "user", content: m.content };
    const shown = m.recipes?.length
      ? `\n[Recipes shown: ${m.recipes
          .map((r, i) => `${i + 1}. ${r.title}${r.ingredients.length ? ` (${r.ingredients.join(", ")})` : ""}`)
          .join("; ")}]`
      : "";
    return { role: "assistant", content: `${m.content}${shown}` };
  });
}

export interface ChatRecipe {
  title: string;
  description: string;
  cookTime: string;
  difficulty: "Easy" | "Medium" | "Hard";
  servings: number;
  ingredients: Array<{ name: string; quantity: string; unit: string; inPantry: boolean }>;
}

/** Runs one chat turn. Throws if the AI call fails or returns nothing usable. */
export async function runRecipeChat(params: {
  ctx: RecipeContext;
  messages: ChatMessage[];
  mealType: string;
  model?: string;
  /** Extra instruction after the conversation, e.g. a diet retry note */
  note?: string;
}): Promise<{ reply: string; recipes: ChatRecipe[] }> {
  const completion = await getOpenAI().chat.completions.create({
    model: params.model ?? RECIPE_MODEL,
    messages: [
      cachedRules(CHAT_RULES),
      { role: "system", content: buildUserContext(params.ctx, params.mealType) },
      ...toOpenAIMessages(params.messages),
      ...(params.note ? [{ role: "system" as const, content: params.note }] : []),
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "recipe_chat", strict: true, schema: RESPONSE_SCHEMA },
    },
    reasoning_effort: "low",
    // Includes the model's hidden reasoning; replies without instructions fit easily
    max_completion_tokens: 4000,
    prompt_cache_key: PROMPT_CACHE_KEYS.recipeChat,
  });
  logCacheUse("recipe chat", completion.usage);

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("No response from AI");
  const parsed = JSON.parse(content) as { reply?: unknown; recipes?: unknown };
  const reply = typeof parsed.reply === "string" ? parsed.reply.trim() : "";
  const recipes = Array.isArray(parsed.recipes) ? (parsed.recipes.slice(0, MAX_RECIPES) as ChatRecipe[]) : [];
  if (!reply && recipes.length === 0) throw new Error("Empty AI response");
  return { reply, recipes };
}
