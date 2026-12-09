import { useMemo, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import { layout, role, space, text } from "../lib/theme";
import { findPantryMatch } from "../lib/ingredients";
import type { PantryItemResponse, ScanArea, ScannedItem } from "../lib/api";
import { Button } from "./Button";
import { Mark } from "./Mark";
import { ScanItemSheet, type EditableItem } from "./ScanItemSheet";
import { usePreview } from "../lib/dev-preview";

/**
 * Review screen after a kitchen photo scan.
 * - "Take a look": the AI's guesses. Each needs Keep, Edit, or Remove (or "Keep all").
 * - "Found in your photo": items the AI is sure about, checked by default. With groupByArea
 *   (onboarding, several photos) they're listed under Fridge, Pantry and Spice rack instead.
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
  title?: string;
  /** Above the title, scrolling with the page: a back button or step header */
  header?: ReactNode;
  /** List found items under each kitchen area rather than one list */
  groupByArea?: boolean;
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

export function ScanReview({
  scanned,
  pantry,
  saving,
  onSubmit,
  title = "Review your scan",
  header,
  groupByArea = false,
}: ScanReviewProps) {
  const [items, setItems] = useState<ReviewItem[]>(() =>
    scanned.map((s, i) => ({
      id: String(i),
      name: s.name,
      quantity: s.quantity,
      unit: s.unit,
      category: s.category,
      status: s.confidence === "guess" ? "pending" : "kept",
      // Already in the kitchen: shown, but left unchecked so it isn't added twice by accident
      checked: s.confidence !== "guess" && findPantryMatch(s.name, pantry) === undefined,
    }))
  );
  const preview = usePreview();
  const [sheet, setSheet] = useState<SheetState>(preview === "item" ? { mode: "add" } : null);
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

  const AREAS: ScanArea[] = ["fridge", "pantry", "spice"];
  const groups: Array<{ label: string; items: ReviewItem[] }> = groupByArea
    ? AREAS.map((a) => ({ label: AREA_LABELS[a], items: kept.filter((i) => i.category === a) })).filter((g) => g.items.length > 0)
    : [{ label: "Found in your photo", items: kept }];

  const foundRow = (item: ReviewItem) => (
    <Pressable
      key={item.id}
      onPress={() => setSheet({ mode: "edit", id: item.id })}
      accessibilityRole="button"
      accessibilityHint="Change the item or where it goes"
      style={({ pressed }) => [styles.foundRow, pressed && { backgroundColor: role.sand }]}
    >
      <Pressable
        onPress={() => update(item.id, { checked: !item.checked })}
        hitSlop={12}
        accessibilityRole="checkbox"
        accessibilityLabel={item.name}
        accessibilityState={{ checked: item.checked }}
      >
        <Mark on={item.checked} />
      </Pressable>
      <View style={styles.itemWords}>
        <Text style={[text.label, { color: role.ink }]}>{item.name}</Text>
        <Text style={[text.small, { color: role.muted }]}>{subLine(item)}</Text>
      </View>
      {groupByArea ? null : <Text style={[text.small, { color: role.muted }]}>{AREA_LABELS[item.category]}</Text>}
    </Pressable>
  );

  const addLabel = saving
    ? "Adding..."
    : selected.length > 0
    ? `Add ${plural(selected.length, "item")}${pending.length ? ` · ${pending.length} to review` : ""}`
    : `Review ${plural(pending.length, "item")}`;

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {header}
        <Text style={[text.title, styles.title]} accessibilityRole="header">
          {title}
        </Text>

        {pending.length > 0 && (
          <View style={styles.firstSection}>
            <View style={styles.sectionHeader}>
              <Text style={[text.heading, styles.sectionTitle]}>Take a look ({pending.length})</Text>
              <Button title="Keep all" variant="secondary" compact onPress={keepAll} />
            </View>
            <Text style={[text.small, styles.hint]}>We weren't sure about these.</Text>
            <View style={styles.list}>
              {pending.map((item) => (
                <View key={item.id} style={styles.guess}>
                  <View style={styles.guessTop}>
                    <View style={styles.itemWords}>
                      <Text style={[text.label, { color: role.ink }]}>{item.name}?</Text>
                      <Text style={[text.small, { color: role.muted }]}>{subLine(item)}</Text>
                    </View>
                    <Text style={[text.small, { color: role.muted }]}>{AREA_LABELS[item.category]}</Text>
                  </View>
                  <View style={styles.guessActions}>
                    <Button
                      title="Keep"
                      compact
                      style={styles.guessButton}
                      onPress={() => update(item.id, { status: "kept", checked: true })}
                    />
                    <Button
                      title="Edit"
                      variant="secondary"
                      compact
                      style={styles.guessButton}
                      onPress={() => setSheet({ mode: "edit", id: item.id })}
                    />
                    <Button
                      title="Remove"
                      variant="secondary"
                      compact
                      style={styles.guessButton}
                      onPress={() => remove(item.id)}
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {groups.map((group, i) => (
          <View key={group.label} style={pending.length > 0 || i > 0 ? styles.section : styles.firstSection}>
            <Text style={[text.heading, styles.groupTitle]}>
              {group.label} ({group.items.length})
            </Text>
            <View style={styles.list}>{group.items.map(foundRow)}</View>
          </View>
        ))}

        <Button
          title="Add something we missed"
          variant="secondary"
          icon={<Plus size={20} strokeWidth={1.6} color={role.ink} />}
          onPress={() => setSheet({ mode: "add" })}
          style={styles.addMissed}
        />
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  scroll: { paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  title: { color: role.ink, marginTop: space[8], marginBottom: space[4] },
  firstSection: { marginTop: space[2] },
  section: { marginTop: 36 },
  sectionHeader: { flexDirection: "row", alignItems: "center" },
  sectionTitle: { flex: 1, color: role.ink },
  hint: { color: role.muted, marginBottom: 14 },
  groupTitle: { color: role.ink, marginBottom: space[3] },
  list: { borderTopWidth: 1, borderTopColor: role.line },
  guess: { paddingVertical: space[4], gap: space[3], borderBottomWidth: 1, borderBottomColor: role.line },
  guessTop: { flexDirection: "row", alignItems: "center" },
  guessActions: { flexDirection: "row", gap: space[2] },
  guessButton: { flex: 1, paddingHorizontal: 0 },
  foundRow: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  itemWords: { flex: 1, gap: 1 },
  addMissed: { marginTop: 28 },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: space[3],
    paddingBottom: layout.footerBottom,
    borderTopWidth: 1,
    borderTopColor: role.line,
    backgroundColor: role.page,
  },
});
