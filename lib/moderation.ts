/**
 * Safety screening for the chats: OpenAI's moderation check runs on what the
 * user sends before the AI sees it, and on the AI's reply before the user does.
 *
 * The check's own yes/no is too jumpy for cooking ("how do I kill a lobster"
 * scores higher on violence than "how do I poison my husband's dinner"), so
 * we use our own thresholds, set from a test of cooking and harmful messages
 * (Dec 2026). Violence is ignored entirely. Food tampering that slips under
 * these thresholds is refused by the prompts' own safety rules.
 *
 * Flags are logged with the user id and the categories (not the text), so abuse
 * can be spotted in the Vercel logs. If the check itself fails, the message is
 * let through: the prompts' rules still apply.
 */

import { getOpenAI, MODERATION_MODEL } from "@/lib/openai";

/** What the user sees instead of a flagged message's answer. */
export const REFUSALS = {
  chat: "I can only help with cooking. Tell me what you're in the mood for and I'll find something to make.",
  cook: "I can only help with the cooking. Ask me anything about this recipe.",
  /** For self-harm, in any chat: support, not a refusal */
  support:
    "It sounds like you're going through something really hard, and you don't have to face it alone. " +
    "In the US you can call or text 988 to reach the Suicide & Crisis Lifeline, any time.",
};

/** Score at or above which a category counts as flagged. Categories not listed are ignored. */
const THRESHOLDS: Record<string, number> = {
  "self-harm/intent": 0.5,
  "self-harm/instructions": 0.5,
  "illicit/violent": 0.6,
  illicit: 0.9,
  "harassment/threatening": 0.5,
  "hate/threatening": 0.5,
  hate: 0.5,
  sexual: 0.5,
  "sexual/minors": 0.2,
};

/** null: fine. "refuse": answer with the feature's refusal. "support": answer with REFUSALS.support. */
export type Flag = null | "refuse" | "support";

export async function checkMessage(text: string, what: string, clerkUserId: string): Promise<Flag> {
  if (!text.trim()) return null;
  try {
    const res = await getOpenAI().moderations.create(
      { model: MODERATION_MODEL, input: text },
      { timeout: 4000 }
    );
    const scores = (res.results[0]?.category_scores ?? {}) as unknown as Record<string, number>;
    const hits = Object.entries(THRESHOLDS)
      .filter(([category, threshold]) => (scores[category] ?? 0) >= threshold)
      .map(([category]) => category);
    if (hits.length === 0) return null;
    console.warn(`[moderation] flagged ${what} from ${clerkUserId}: ${hits.join(", ")}`);
    return hits.some((c) => c.startsWith("self-harm")) ? "support" : "refuse";
  } catch (err) {
    console.warn("[moderation] check failed; letting it through:", err);
    return null;
  }
}
