import { Pressable, StyleSheet, Text } from "react-native";
import { useRouter } from "expo-router";
import type { RecipeResponse } from "../lib/api";
import { requestCook } from "../lib/cook-session";
import { colors, fonts, radii } from "../lib/theme";

/**
 * "Let's cook" on a recipe card (Home picks, For you, Cookbook): opens Cook mode.
 * Pass savedId for cookbook recipes so finishing marks that copy as cooked.
 */
export function LetsCookButton({ recipe, savedId }: { recipe: RecipeResponse; savedId?: number }) {
  const router = useRouter();
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.8 }]}
      onPress={(e) => {
        e.stopPropagation(); // don't also open the recipe
        requestCook(recipe, savedId, () => router.push("/cook-mode"));
      }}
      hitSlop={6}
      accessibilityLabel={`Let's cook ${recipe.title}`}
    >
      <Text style={styles.text}>Let's cook</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  text: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.bg,
  },
});
