import type { StyleProp, ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import type { RecipeResponse } from "../lib/api";
import { requestCook } from "../lib/cook-session";
import { Button } from "./Button";

/**
 * "Let's cook" on a recipe (Home picks, For you, Cookbook): opens Cook mode.
 * Pass savedId for cookbook recipes so finishing marks that copy as cooked.
 * Compact green in a recipe row; full-size cream on the green top pick.
 */
export function LetsCookButton({
  recipe,
  savedId,
  onGreen = false,
  style,
}: {
  recipe: RecipeResponse;
  savedId?: number;
  onGreen?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  return (
    <Button
      title="Let's cook"
      variant={onGreen ? "cream" : "primary"}
      compact={!onGreen}
      style={style}
      onPress={() => requestCook(recipe, savedId, () => router.push("/cook-mode"))}
    />
  );
}
