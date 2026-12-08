import { StyleSheet } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import type { ChatRecipe, PantryItemResponse } from "../../lib/api";
import { RecipeCard } from "../RecipeCard";

/** A recipe card in the chat: the shared card, fading in after `delay` ms so cards arrive one by one. */

interface ChatRecipeCardProps {
  recipe: ChatRecipe;
  pantry: PantryItemResponse[];
  delay: number;
  animate: boolean;
  onPress: () => void;
}

export function ChatRecipeCard({ recipe, pantry, delay, animate, onPress }: ChatRecipeCardProps) {
  return (
    <Animated.View entering={animate ? FadeIn.delay(delay).duration(280) : undefined}>
      <RecipeCard recipe={recipe} pantry={pantry} onPress={onPress} style={styles.card} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 10,
  },
});
