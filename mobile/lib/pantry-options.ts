/**
 * Choices offered when adding or editing a kitchen item.
 * Shared by the Kitchen tab and the photo scan review screen.
 */

/** The three kitchen areas, in tab order */
export const KITCHEN_AREAS = [
  { key: "fridge", label: "Fridge" },
  { key: "spice", label: "Spice rack" },
  { key: "pantry", label: "Pantry" },
] as const;

export const QUANTITIES = [
  0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32, 48, 64,
];

export const UNITS = [
  "ct",
  "oz", "lbs", "g",
  "tsp", "tbsp", "cup", "fl oz", "pint", "quart", "gallon", "mL", "L",
  "clove", "slice", "can", "stick", "head", "sprig",
  "dozen", "bunch",
];

/** Quantity choices that always include `current` (e.g. 15 eggs from a scan), in order. */
export function quantityOptions(current: number): number[] {
  return QUANTITIES.includes(current)
    ? QUANTITIES
    : [...QUANTITIES, current].sort((a, b) => a - b);
}
