import { parseQuantity } from "../../lib/cook-utils";

const FRACTIONS: Array<[number, string]> = [
  [0.125, "1/8"], [0.25, "1/4"], [1 / 3, "1/3"], [0.5, "1/2"], [2 / 3, "2/3"], [0.75, "3/4"],
];

/** "0.33" → "1/3", "1.5" → "1 1/2", "8" → "8": how amounts read on the review screen and in the edit field */
export function amountText(quantity: string): string {
  const n = Number(quantity);
  if (!Number.isFinite(n) || n <= 0) return quantity;
  if (n >= 10) return String(Math.round(n * 10) / 10);
  const whole = Math.floor(n);
  const rest = n - whole;
  if (rest < 0.06) return String(whole);
  if (rest > 0.94) return String(whole + 1);
  const [value, label] = FRACTIONS.reduce((best, cur) => (Math.abs(cur[0] - rest) < Math.abs(best[0] - rest) ? cur : best));
  // Not near a kitchen fraction: keep the decimal
  if (Math.abs(value - rest) > 0.04) return String(Math.round(n * 100) / 100);
  return whole > 0 ? `${whole} ${label}` : label;
}

/** What the person typed ("1/2", "1 1/2", "2.5") as the amount the recipe stores, or null if it isn't one */
export function amountValue(typed: string): string | null {
  const n = parseQuantity(typed);
  if (n === null || !Number.isFinite(n) || n <= 0) return null;
  return String(Math.round(n * 100) / 100);
}
