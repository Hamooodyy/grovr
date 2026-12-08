import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Leaf } from "lucide-react-native";
import type { ChatRecipe, PantryItemResponse } from "../../lib/api";
import { countKitchenMatches, findPantryMatch } from "../../lib/ingredients";
import { colors, fonts, type as typ } from "../../lib/theme";
import { Card } from "../Card";
import { Tag } from "../Tag";

/**
 * A recipe card in the chat. Says why it was picked when it uses something the
 * user needs to use up, and rises in after `delay` ms so cards arrive one by one.
 */

interface ChatRecipeCardProps {
  recipe: ChatRecipe;
  pantry: PantryItemResponse[];
  delay: number;
  animate: boolean;
  onPress: () => void;
}

/** "Uses your spinach · use soon" for the most urgent kitchen item the recipe uses, if any. */
function whyLine(recipe: ChatRecipe, pantry: PantryItemResponse[]): string | null {
  const matches = recipe.ingredients
    .map((i) => findPantryMatch(i.name, pantry))
    .filter((m): m is PantryItemResponse => !!m && (m.status === "urgent" || m.status === "use_soon"));
  const best = matches.find((m) => m.status === "urgent") ?? matches[0];
  if (!best) return null;
  return `Uses your ${best.name} · ${best.status === "urgent" ? "use today" : "use soon"}`;
}

export function ChatRecipeCard({ recipe, pantry, delay, animate, onPress }: ChatRecipeCardProps) {
  const { inKitchen, need } = countKitchenMatches(recipe.ingredients, pantry);
  const why = whyLine(recipe, pantry);

  return (
    <Animated.View entering={animate ? FadeInDown.delay(delay).springify().damping(18) : undefined}>
      <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85 }}>
        <Card elevation="sm" style={styles.card}>
          {why && (
            <View style={styles.why}>
              <Leaf size={13} color={colors.accent2[700]} />
              <Text style={styles.whyText}>{why}</Text>
            </View>
          )}
          <Text style={styles.title}>{recipe.title}</Text>
          <Text style={styles.meta}>
            {recipe.cookTime} · {recipe.difficulty} · {recipe.servings} servings
          </Text>
          <View style={styles.tags}>
            <Tag label={`${inKitchen} in your kitchen`} variant="accent2" />
            <Tag
              label={need > 0 ? `Need ${need} more` : "You have everything"}
              variant={need > 0 ? "accent" : "accent2"}
            />
          </View>
        </Card>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 10,
  },
  why: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 6,
  },
  whyText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 12,
    color: colors.accent2[700],
  },
  title: {
    ...typ.cardTitle,
    color: colors.text,
  },
  meta: {
    ...typ.secondary,
    color: colors.neutral[600],
    marginTop: 4,
  },
  tags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
});
