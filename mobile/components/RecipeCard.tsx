import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { Leaf } from "lucide-react-native";
import type { PantryItemResponse, RecipeIngredient } from "../lib/api";
import { countKitchenMatches, expiringReason } from "../lib/ingredients";
import { colors, fonts, type as typ } from "../lib/theme";
import { Card } from "./Card";
import { Tag } from "./Tag";

/**
 * The one recipe card used everywhere (Home picks, the Cook tab, the recipe chat),
 * so recipes look the same wherever they appear. Kitchen counts and the
 * "Uses your spinach · use soon" line come from the user's live kitchen.
 */

export interface RecipeCardRecipe {
  title: string;
  cookTime: string;
  difficulty: string;
  servings: number;
  ingredients: RecipeIngredient[];
}

interface RecipeCardProps {
  recipe: RecipeCardRecipe;
  pantry: PantryItemResponse[];
  onPress: () => void;
  /** Optional control in the top-right corner (e.g. thumbs) */
  action?: ReactNode;
  /** Optional control at the bottom right, beside the kitchen tags (e.g. "Let's cook") */
  footer?: ReactNode;
  style?: ViewStyle;
}

export function RecipeCard({ recipe, pantry, onPress, action, footer, style }: RecipeCardProps) {
  const { inKitchen, need } = countKitchenMatches(recipe.ingredients, pantry);
  const why = expiringReason(recipe.ingredients, pantry);

  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.85 }}>
      <Card elevation="sm" style={style}>
        {why && (
          <View style={styles.why}>
            <Leaf size={13} color={colors.accent2[700]} />
            <Text style={styles.whyText}>{why}</Text>
          </View>
        )}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{recipe.title}</Text>
            <Text style={styles.meta}>
              {recipe.cookTime} · {recipe.difficulty} · {recipe.servings} servings
            </Text>
          </View>
          {action}
        </View>
        <View style={styles.bottomRow}>
          <View style={styles.tags}>
            {need > 0 ? (
              <>
                <Tag label={`${inKitchen} in your kitchen`} variant="accent2" />
                <Tag label={`Need ${need} more`} variant="accent" />
              </>
            ) : (
              // One tag when nothing's missing: the count would be redundant, and two tags crowd the button
              <Tag label="You have everything" variant="accent2" />
            )}
          </View>
          {footer}
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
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
  bottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 10,
    marginTop: 10,
  },
  tags: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
});
