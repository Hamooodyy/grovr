import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radii, type as typ, layout } from "../lib/theme";
import { findPantryMatch } from "../lib/ingredients";
import type { PantryItemResponse, ScanArea, ScannedItem } from "../lib/api";
import { Button } from "./Button";
import { Tag } from "./Tag";
import { ScanItemSheet, type EditableItem } from "./ScanItemSheet";

/**
 * Review screen after a kitchen photo scan.
 * - "Take a look": the AI's guesses. Each needs Keep, Edit, or Remove (or "Keep all").
 * - "Found in your photo": items the AI is sure about, checked by default.
 * Every item shows the kitchen tab it will go to; tapping it opens the edit sheet to change that.
 * Adding works even with guesses left undecided: the user is asked whether to add or skip them.
 */

interface ReviewItem extends EditableItem {
  id: string;
  status: "pending" | "kept"; // pending = still in "Take a look"
  checked: boolean;
}

interface ScanReviewProps {
  scanned: ScannedItem[];
  pantry: PantryItemResponse[]; // the user's kitchen, for "In kitchen" tags
  saving: boolean;
  onSubmit: (items: EditableItem[]) => void;
}

type SheetState =
  | { mode: "edit"; id: string }
  | { mode: "add" }
  | null;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const AREA_LABELS: Record<ScanArea, string> = { fridge: "Fridge", pantry: "Pantry", spice: "Spice rack" };

/** The tab most items went to: the default for items the user adds by hand. */
function mostCommonArea(items: ScannedItem[]): ScanArea {
  const counts: Record<ScanArea, number> = { fridge: 0, pantry: 0, spice: 0 };
  items.forEach((i) => counts[i.category]++);
  return (Object.keys(counts) as ScanArea[]).reduce((a, b) => (counts[b] > counts[a] ? b : a), "pantry");
}

export function ScanReview({ scanned, pantry, saving, onSubmit }: ScanReviewProps) {
  const [items, setItems] = useState<ReviewItem[]>(() =>
    scanned.map((s, i) => ({
      id: String(i),
      name: s.name,
      quantity: s.quantity,
      unit: s.unit,
      category: s.category,
      status: s.confidence === "guess" ? "pending" : "kept",
      checked: s.confidence !== "guess",
    }))
  );
  const [sheet, setSheet] = useState<SheetState>(null);
  const [nextId, setNextId] = useState(scanned.length);
  const defaultArea = useMemo(() => mostCommonArea(scanned), [scanned]);

  const pending = items.filter((i) => i.status === "pending");
  const kept = items.filter((i) => i.status === "kept");
  const selected = kept.filter((i) => i.checked);

  const update = (id: string, changes: Partial<ReviewItem>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...changes } : i)));
  const remove = (id: string) => setItems((prev) => prev.filter((i) => i.id !== id));
  const keepAll = () =>
    setItems((prev) => prev.map((i) => (i.status === "pending" ? { ...i, status: "kept", checked: true } : i)));

  const sheetInitial: EditableItem = useMemo(() => {
    if (sheet?.mode === "edit") {
      const item = items.find((i) => i.id === sheet.id);
      if (item) return { name: item.name, quantity: item.quantity, unit: item.unit, category: item.category };
    }
    return { name: "", quantity: 1, unit: "ct", category: defaultArea };
  }, [sheet, items, defaultArea]);

  function handleSheetSave(edited: EditableItem) {
    if (sheet?.mode === "edit") {
      // Editing a guess counts as keeping it
      update(sheet.id, { ...edited, status: "kept", checked: true });
    } else {
      setItems((prev) => [...prev, { ...edited, id: `added-${nextId}`, status: "kept", checked: true }]);
      setNextId((n) => n + 1);
    }
    setSheet(null);
  }

  const toPayload = (list: ReviewItem[]): EditableItem[] =>
    list.map(({ name, quantity, unit, category }) => ({ name, quantity, unit, category }));

  function handleAdd() {
    if (pending.length === 0) {
      onSubmit(toPayload(selected));
      return;
    }
    // Soft block: undecided guesses don't stop the user, but they choose what happens to them
    const buttons: Array<{ text: string; style?: "cancel"; onPress?: () => void }> = [
      { text: "Add them anyway", onPress: () => onSubmit(toPayload([...selected, ...pending])) },
    ];
    if (selected.length > 0) {
      buttons.push({ text: "Skip them", onPress: () => onSubmit(toPayload(selected)) });
    }
    buttons.push({ text: "Cancel", style: "cancel" });
    Alert.alert(
      `Add the ${plural(pending.length, "item")} you haven't reviewed?`,
      "These are the AI's best guesses, so they may not be right.",
      buttons
    );
  }

  const inKitchen = (name: string) => findPantryMatch(name, pantry) !== undefined;
  const subLine = (item: ReviewItem) =>
    `${item.quantity} ${item.unit}${inKitchen(item.name) ? " · already in your kitchen" : ""}`;

  const addLabel = saving
    ? "Adding..."
    : selected.length > 0
    ? `Add ${plural(selected.length, "item")}${pending.length ? ` · ${pending.length} to review` : ""}`
    : `Review ${plural(pending.length, "item")}`;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Review your scan</Text>
        <Text style={styles.disclaimer}>
          AI can make mistakes. Double-check before adding. Tap an item to change it or the tab it goes to.
        </Text>

        {pending.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionLabel}>Take a look ({pending.length})</Text>
              <Pressable onPress={keepAll} hitSlop={10}>
                <Text style={styles.link}>Keep all</Text>
              </Pressable>
            </View>
            <Text style={styles.sectionHint}>We weren't sure about these.</Text>
            {pending.map((item) => (
              <View key={item.id} style={styles.guessCard}>
                <View style={styles.rowTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemName}>{item.name}?</Text>
                    <Text style={styles.itemSub}>{subLine(item)}</Text>
                  </View>
                  <Tag label={AREA_LABELS[item.category]} variant="accent2" />
                </View>
                <View style={styles.guessActions}>
                  <SmallButton label="Keep" primary onPress={() => update(item.id, { status: "kept", checked: true })} />
                  <SmallButton label="Edit" onPress={() => setSheet({ mode: "edit", id: item.id })} />
                  <SmallButton label="Remove" onPress={() => remove(item.id)} />
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Found in your photo ({kept.length})</Text>
          {kept.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.itemRow, !item.checked && styles.itemRowOff]}
              onPress={() => setSheet({ mode: "edit", id: item.id })}
            >
              <Pressable
                onPress={() => update(item.id, { checked: !item.checked })}
                hitSlop={12}
                style={[styles.checkbox, item.checked && styles.checkboxOn]}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.checked }}
              >
                {item.checked && <Text style={styles.checkmark}>✓</Text>}
              </Pressable>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemSub}>{subLine(item)}</Text>
              </View>
              <Tag label={AREA_LABELS[item.category]} variant="accent2" />
            </Pressable>
          ))}
          <Pressable style={styles.addMissed} onPress={() => setSheet({ mode: "add" })}>
            <Text style={styles.link}>+ Add something we missed</Text>
          </Pressable>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={addLabel}
          onPress={handleAdd}
          disabled={saving || (selected.length === 0 && pending.length === 0)}
        />
      </View>

      <ScanItemSheet
        visible={sheet !== null}
        title={sheet?.mode === "add" ? "Add something we missed" : "Edit item"}
        saveLabel={sheet?.mode === "add" ? "Add to list" : "Save"}
        initial={sheetInitial}
        onSave={handleSheetSave}
        onCancel={() => setSheet(null)}
      />
    </View>
  );
}

function SmallButton({ label, primary, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallBtn,
        primary && styles.smallBtnPrimary,
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.smallBtnText, primary && styles.smallBtnTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: layout.screenGutter,
    paddingBottom: 24,
  },
  title: {
    ...typ.h2,
    color: colors.text,
  },
  disclaimer: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.neutral[600],
    marginTop: 4,
  },
  section: {
    marginTop: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionLabel: {
    ...typ.label,
    color: colors.neutral[700],
    marginBottom: 8,
  },
  sectionHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.neutral[600],
    marginBottom: 10,
  },
  link: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.cta.DEFAULT,
  },
  guessCard: {
    backgroundColor: colors.accent[100],
    borderWidth: 1,
    borderColor: colors.accent[300],
    borderRadius: radii.md,
    padding: 14,
    marginBottom: 8,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  guessActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  smallBtn: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.divider,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  smallBtnPrimary: {
    backgroundColor: colors.cta.DEFAULT,
    borderColor: colors.cta.DEFAULT,
  },
  smallBtnText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.text,
  },
  smallBtnTextPrimary: {
    color: colors.bg,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: 26,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 12,
  },
  itemRowOff: {
    opacity: 0.5,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.neutral[500],
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: colors.cta.DEFAULT,
    borderColor: colors.cta.DEFAULT,
  },
  checkmark: {
    color: colors.bg,
    fontFamily: fonts.bodyBold,
    fontSize: 13,
  },
  itemName: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
  },
  itemSub: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: colors.neutral[600],
    marginTop: 1,
  },
  addMissed: {
    paddingVertical: 12,
    alignItems: "center",
  },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 8,
    paddingBottom: 34,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
  },
});
