/**
 * Request body validation for API routes (Zod). Each route describes the body it accepts;
 * anything else gets a 400 before it reaches the database or an AI prompt.
 * Unknown fields are dropped, not rejected, so older app versions keep working.
 */

import { NextResponse } from "next/server";
import { z } from "zod";

type Failure = { response: NextResponse };

/** Parses the JSON body against `schema`. Returns the clean data, or a 400 response to send back. */
export async function readBody<S extends z.ZodType>(
  request: Request,
  schema: S
): Promise<{ data: z.infer<S> } | Failure> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { response: NextResponse.json({ error: "Invalid JSON" }, { status: 400 }) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    return {
      response: NextResponse.json({ error: `Invalid request. ${where}${issue?.message ?? ""}`.trim() }, { status: 400 }),
    };
  }
  return { data: parsed.data };
}

// ── Shared field rules ──

/** A database row id */
export const id = z.number().int().positive();

/** A food or item name, as typed or scanned */
export const itemName = z.string().trim().min(1).max(120);

/** A unit like "cup" or "fl oz" */
export const unit = z.string().trim().max(20);

/** A kitchen amount */
export const amount = z.number().finite().positive().max(100_000);

/** A recipe amount, which the app sends as text ("0.5") but older versions sometimes as a number */
export const recipeAmount = z.union([z.string().max(20), z.number().finite()]).transform(String);

export const kitchenArea = z.enum(["fridge", "spice", "pantry"]);

/** A recipe title */
export const recipeTitle = z.string().trim().min(1).max(160);

/** "YYYY-MM-DD" from the phone; checked properly by resolveUserDate */
export const localDate = z.string().max(10);

/** A recipe ingredient as the app sends it */
export const recipeIngredient = z.object({
  name: z.string().max(120),
  quantity: recipeAmount.optional(),
  unit: z.string().max(20).nullish(),
  inPantry: z.boolean().optional(),
});
