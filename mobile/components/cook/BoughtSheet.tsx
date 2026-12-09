import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import type { RecipeIngredient } from "../../lib/api";
import { role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { Mark } from "../Mark";
import { Row } from "../Row";
import { Sheet } from "../Sheet";

/**
 * Asked when starting Cook mode with ingredients that aren't in the kitchen:
 * "Did you buy these?" Checked items get added to the kitchen before cooking,
 * so the deduction at the end works out.
 */

interface BoughtSheetProps {
  visible: boolean;
  items: RecipeIngredient[]; // missing or not enough, at the chosen servings
  busy: boolean;
  onAddAndStart: (bought: RecipeIngredient[]) => void;
  onStartAnyway: () => void;
  onClose: () => void;
}

export function BoughtSheet({ visible, items, busy, onAddAndStart, onStartAnyway, onClose }: BoughtSheetProps) {
  const [checked, setChecked] = useState<boolean[]>([]);

  // Everything starts checked each time the sheet opens
  useEffect(() => {
    if (visible) setChecked(items.map(() => true));
  }, [visible, items]);

  const bought = items.filter((_, i) => checked[i]);

  return (
    <Sheet visible={visible} onClose={busy ? () => {} : onClose} title="Did you buy these?">
      <Text style={[text.body, styles.sentence]}>
        {items.length === 1 ? "This isn't" : "These aren't"} in your kitchen yet. We'll add what you bought.
      </Text>
      <ScrollView style={styles.list}>
        {items.map((ing, i) => (
          <Row
            key={`${ing.name}-${i}`}
            label={ing.name.charAt(0).toUpperCase() + ing.name.slice(1)}
            lead={<Mark on={!!checked[i]} />}
            trail={
              <Text style={[text.small, { color: role.muted }]}>
                {ing.quantity} {ing.unit}
              </Text>
            }
            accessibilityRole="checkbox"
            checked={!!checked[i]}
            onPress={() => setChecked((prev) => prev.map((c, j) => (j === i ? !c : c)))}
          />
        ))}
      </ScrollView>
      <View style={styles.actions}>
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={role.green} />
            <Text style={[text.small, { color: role.muted }]}>Adding to your kitchen...</Text>
          </View>
        ) : (
          <>
            <Button
              title={
                bought.length === items.length || bought.length === 0
                  ? "I bought these"
                  : `I bought ${bought.length} of ${items.length}`
              }
              onPress={() => onAddAndStart(bought)}
            />
            <Button title="Start without them" variant="quiet" onPress={onStartAnyway} />
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sentence: { color: role.muted, marginTop: -12, marginBottom: 20 },
  list: { maxHeight: 280, borderTopWidth: 1, borderTopColor: role.line },
  actions: { gap: 10, marginTop: 20 },
  busy: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space[3], minHeight: 54 },
});
