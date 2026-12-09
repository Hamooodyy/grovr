/**
 * Helpers for Cook mode: scaling amounts for a different number of servings,
 * finding times in a step ("simmer 10 minutes") to offer timers, and working
 * out which ingredients a step uses.
 */

import type { RecipeIngredient } from "./api";

const UNICODE_FRACTIONS: Record<string, number> = {
  "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875,
};

/** "1", "0.5", "1/2", "1 1/2", "¾", "1½", "2-3" (first number) → number; null if it isn't a number */
export function parseQuantity(raw: string): number | null {
  const q = raw.trim();
  if (!q) return null;
  const uni = q.match(/^(\d+)?\s*([¼½¾⅓⅔⅛⅜⅝⅞])/);
  if (uni) return (uni[1] ? Number(uni[1]) : 0) + UNICODE_FRACTIONS[uni[2]];
  const mixed = q.match(/^(\d+)\s+(\d+)\/(\d+)/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = q.match(/^(\d+)\/(\d+)/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  const num = q.match(/^\d+(\.\d+)?/);
  return num ? Number(num[0]) : null;
}

const NICE_FRACTIONS: Array<[number, string]> = [
  [0.125, "⅛"], [0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"],
];

/** 1.5 → "1½", 0.333 → "⅓", 2 → "2", 12.4 → "12" */
export function formatQuantity(n: number): string {
  if (n >= 10) return String(Math.round(n));
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.06) return String(whole);
  if (rest > 0.94) return String(whole + 1);
  const [, symbol] = NICE_FRACTIONS.reduce((best, cur) =>
    Math.abs(cur[0] - rest) < Math.abs(best[0] - rest) ? cur : best
  );
  return whole > 0 ? `${whole}${symbol}` : symbol;
}

/** Scales an amount by `factor`; leaves non-numeric amounts ("to taste") as they are. */
export function scaleQuantity(quantity: string, factor: number): string {
  if (factor === 1) return quantity;
  const n = parseQuantity(quantity);
  return n === null ? quantity : formatQuantity(n * factor);
}

export interface StepTimer {
  seconds: number;
  label: string; // "6:00", "1:30:00"
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (x: number) => String(x).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/**
 * Times mentioned in a step, for "Start timer" buttons. Ranges use the upper
 * end ("3 to 4 minutes" → 4:00) so food isn't pulled out early.
 */
/** "12 min", "1 hr 30 min", "45 sec": for a button that starts a timer */
export function durationWords(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} hr` : `${h} hr ${m} min`;
}

export function findStepTimers(step: string): StepTimer[] {
  const pattern = /(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/gi;
  const seen = new Set<number>();
  const timers: StepTimer[] = [];
  for (const match of step.matchAll(pattern)) {
    const amount = Number(match[2] ?? match[1]);
    const unit = match[3].toLowerCase();
    const seconds = Math.round(
      unit.startsWith("h") ? amount * 3600 : unit.startsWith("m") ? amount * 60 : amount
    );
    if (seconds < 10 || seconds > 12 * 3600 || seen.has(seconds)) continue;
    seen.add(seconds);
    timers.push({ seconds, label: durationWords(seconds) });
  }
  return timers;
}

// Words too generic to tie an ingredient to a step on their own
const GENERIC_WORDS = new Set([
  "fresh", "large", "small", "medium", "whole", "dried", "ground", "chopped", "sliced", "diced",
  "plain", "extra", "virgin", "boneless", "skinless", "frozen", "canned", "unsalted", "salted",
]);

/** Ingredients a step mentions, by full name or a distinctive word ("chicken breast" ↔ "the chicken"). */
export function ingredientsForStep<T extends Pick<RecipeIngredient, "name">>(step: string, ingredients: T[]): T[] {
  const text = step.toLowerCase();
  return ingredients.filter((ing) => {
    const name = ing.name.toLowerCase();
    if (text.includes(name)) return true;
    return name
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !GENERIC_WORDS.has(w))
      .some((w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(text));
  });
}
