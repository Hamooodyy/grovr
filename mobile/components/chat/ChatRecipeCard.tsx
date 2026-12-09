import { Pressable } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { ChevronRight } from "lucide-react-native";
import type { ChatRecipe, PantryItemResponse } from "../../lib/api";
import { role } from "../../lib/theme";
import { RecipeCard } from "../RecipeCard";

/** A recipe in the chat: the shared recipe row ending in a chevron, fading in after `delay` ms so they arrive one by one. */

interface ChatRecipeCardProps {
  recipe: ChatRecipe;
  pantry: PantryItemResponse[];
  delay: number;
  animate: boolean;
  onPress: () => void;
}

export function ChatRecipeCard({ recipe, pantry, delay, animate, onPress }: ChatRecipeCardProps) {
  const reduced = useReducedMotion();
  return (
    <Animated.View entering={animate && !reduced ? FadeIn.delay(delay).duration(280) : undefined}>
      <RecipeCard
        recipe={recipe}
        pantry={pantry}
        onPress={onPress}
        dense
        footer={
          <Pressable onPress={onPress} hitSlop={12} accessibilityLabel={`Open ${recipe.title}`}>
            <ChevronRight size={20} strokeWidth={1.6} color={role.muted} />
          </Pressable>
        }
      />
    </Animated.View>
  );
}
