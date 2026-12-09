import { useGlobalSearchParams, useSegments } from "expo-router";
import type { RecipeResponse } from "./api";

/**
 * Development only: lets app/dev/[screen].tsx open a screen in one of its inner states
 * (for example sign-up at its Verify step) so it can be screenshotted. Anything opened
 * through app/dev counts as a preview, so screens skip saving. Always undefined in a release build.
 */
export function usePreview(): string | undefined {
  const { preview } = useGlobalSearchParams<{ preview?: string }>();
  const segments = useSegments();
  if (!__DEV__) return undefined;
  if (typeof preview === "string") return preview;
  return segments[0] === "dev" ? "dev" : undefined;
}

// Development previews only: the recipe in the design
export const SAMPLE_RECIPE: RecipeResponse = {
  title: "Lemon chicken with wilted spinach",
  description: "Crisp chicken thighs in a bright pan sauce, with spinach stirred through at the end.",
  cookTime: "35 min",
  difficulty: "Easy",
  servings: 2,
  ingredients: [
    ["Chicken thighs", "1.5", "lbs", true],
    ["Spinach", "5", "oz", true],
    ["Garlic", "4", "clove", true],
    ["Rice", "1", "cup", true],
    ["Olive oil", "2", "tbsp", true],
    ["Butter", "1", "tbsp", true],
    ["Smoked paprika", "1", "tsp", true],
    ["Lemons", "2", "ct", false],
    ["Chicken stock", "1", "cup", false],
  ].map(([name, quantity, unit, inPantry]) => ({
    name: name as string,
    quantity: quantity as string,
    unit: unit as string,
    inPantry: inPantry as boolean,
  })),
  instructions: [
    "Start the rice. While it cooks, pat the chicken dry and season it all over with the paprika, salt and pepper.",
    "Heat the oil in a wide pan. Lay the chicken in skin side down and leave it alone for 8 minutes, until deep golden.",
    "Turn the chicken. Add the garlic and butter and cook for 1 minute.",
    "Pour in the stock and the juice of one lemon. Simmer for 12 minutes, until the chicken is cooked through.",
    "Stir in the spinach until it wilts. Serve over the rice with the second lemon, cut into wedges.",
  ],
};
