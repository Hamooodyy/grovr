import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import type { PantryItemResponse, RecipeIngredient } from "../lib/api";
import { countKitchenMatches, expiringReason } from "../lib/ingredients";
import { radii, role, space, text } from "../lib/theme";
import { Tally } from "./Tally";

/**
 * A recipe, used everywhere (Home, the Cook tab, the recipe chat), so recipes read the same wherever
 * they appear. A row on the page: optional clay "Use your spinach before it expires today", the name, the facts,
 * then the tally and count with the action. Counts come from the user's live kitchen.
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
  /** Controls that need their own line under the tally (thumbs) */
  action?: ReactNode;
  /** The control at the end of the tally line (Let's cook, or a chevron) */
  footer?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** The tally line is only as tall as its text (chat rows end in a chevron, not a button) */
  dense?: boolean;
}

/** Between facts on one line: a middle dot with a little extra room either side */
export const DOT = "\u00a0 · \u00a0";

/** "35 min · Easy · 2 servings" */
export function recipeFacts(recipe: RecipeCardRecipe): string {
  return [recipe.cookTime, recipe.difficulty, `${recipe.servings} serving${recipe.servings === 1 ? "" : "s"}`].join(DOT);
}

/** "Have 7 of 9", or "Have all 8" */
export function haveWords(have: number, total: number): string {
  return have === total ? `Have all ${total}` : `Have ${have} of ${total}`;
}

export function RecipeCard({ recipe, pantry, onPress, action, footer, style, dense }: RecipeCardProps) {
  const total = recipe.ingredients.length;
  const { inKitchen } = countKitchenMatches(recipe.ingredients, pantry);
  const why = expiringReason(recipe.ingredients, pantry);
  const all = inKitchen === total && total > 0;

  return (
    <View style={[styles.row, style]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${recipe.title}. ${haveWords(inKitchen, total)} ingredients.`}
        style={({ pressed }) => pressed && { opacity: 0.7 }}
      >
        {why ? <Text style={[text.smallStrong, styles.why]}>{why}</Text> : null}
        <Text style={[text.heading, { color: role.ink }]}>{recipe.title}</Text>
        <Text style={[text.small, styles.facts]}>{recipeFacts(recipe)}</Text>
      </Pressable>
      <View style={[styles.tallyLine, dense && { minHeight: 24 }]}>
        <View style={styles.count}>
          <Tally have={inKitchen} total={total} />
          <Text style={[text.smallStrong, { color: all ? role.sage : role.ink }]} numberOfLines={1}>
            {haveWords(inKitchen, total)}
          </Text>
        </View>
        {footer}
      </View>
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

/** The first pick on Home: a green card with a full-width Let's cook. One per app. */
export function TopPickCard({ recipe, pantry, onPress, footer }: Omit<RecipeCardProps, "action" | "style">) {
  const total = recipe.ingredients.length;
  const { inKitchen } = countKitchenMatches(recipe.ingredients, pantry);
  const why = expiringReason(recipe.ingredients, pantry);
  return (
    <View style={styles.top}>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.8 }}>
        {why ? <Text style={[text.smallStrong, { color: role.mist }]}>{why}</Text> : null}
        <Text style={[text.title, styles.topTitle]}>{recipe.title}</Text>
        <Text style={[text.small, styles.topFacts]}>{recipeFacts(recipe)}</Text>
      </Pressable>
      <View style={styles.topCount}>
        <Tally have={inKitchen} total={total} onGreen />
        <Text style={[text.smallStrong, { color: role.page }]}>{haveWords(inKitchen, total)}</Text>
      </View>
      {footer ? <View style={styles.topAction}>{footer}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingTop: 20, paddingBottom: 20, borderBottomWidth: 1, borderBottomColor: role.line },
  why: { color: role.clay, marginBottom: space[1] },
  facts: { color: role.muted, marginTop: space[1] },
  tallyLine: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: space[3], minHeight: 44 },
  count: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  action: { marginTop: space[3] },
  top: { borderRadius: radii.card, backgroundColor: role.green, padding: space[6] },
  topTitle: { color: role.page, marginTop: space[2] },
  topFacts: { color: role.mist, marginTop: space[2] },
  topCount: { flexDirection: "row", alignItems: "center", gap: space[3], marginTop: 20 },
  topAction: { marginTop: 20 },
});
