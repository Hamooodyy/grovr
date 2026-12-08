import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import type { RecipeIngredient } from "../../lib/api";
import { colors, fonts, radii, type as typ, layout } from "../../lib/theme";
import { Button } from "../Button";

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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>Did you buy these?</Text>
          <Text style={styles.sub}>
            {items.length === 1 ? "This isn't" : "These aren't"} in your kitchen yet. We'll add what you bought.
          </Text>

          <ScrollView style={styles.list}>
            {items.map((ing, i) => (
              <Pressable
                key={`${ing.name}-${i}`}
                onPress={() => setChecked((prev) => prev.map((c, j) => (j === i ? !c : c)))}
                style={styles.row}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: !!checked[i] }}
              >
                <View style={[styles.checkbox, checked[i] && styles.checkboxOn]}>
                  {checked[i] && <Check size={14} color={colors.bg} strokeWidth={3} />}
                </View>
                <Text style={styles.name}>{ing.name}</Text>
                <Text style={styles.qty}>
                  {ing.quantity} {ing.unit}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.actions}>
            {busy ? (
              <View style={styles.busy}>
                <ActivityIndicator color={colors.cta.DEFAULT} />
                <Text style={styles.busyText}>Adding to your kitchen...</Text>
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
                  disabled={bought.length === 0}
                />
                <Button title="Start without them" variant="secondary" onPress={onStartAnyway} />
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    maxHeight: "80%",
    backgroundColor: colors.bg,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingHorizontal: layout.screenGutter,
    paddingBottom: 36,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.neutral[400],
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 14,
  },
  title: { ...typ.h4, color: colors.text },
  sub: { ...typ.bodySm, color: colors.neutral[600], marginTop: 6, marginBottom: 10 },
  list: { flexGrow: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.cta.DEFAULT },
  name: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.text },
  qty: { fontFamily: fonts.body, fontSize: 14, color: colors.neutral[600] },
  actions: { gap: 10, marginTop: 18 },
  busy: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, minHeight: 52 },
  busyText: { fontFamily: fonts.body, fontSize: 15, color: colors.neutral[600] },
});
