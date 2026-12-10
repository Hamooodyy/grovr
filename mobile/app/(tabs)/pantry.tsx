import { useAuth } from "@clerk/expo";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Swipeable, GestureHandlerRootView } from "react-native-gesture-handler";
import { Camera, ChevronRight, Plus } from "lucide-react-native";
import {
  getPantryItems,
  addPantryItem,
  deletePantryItem,
  updatePantryItem,
  type PantryItemResponse,
  ApiError,
} from "../../lib/api";
import { layout, role, space, text } from "../../lib/theme";
import { Chip } from "../../components/Chip";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { Row } from "../../components/Row";
import { Sheet } from "../../components/Sheet";
import { Tabs } from "../../components/Tabs";
import { WheelPicker } from "../../components/WheelPicker";
import { useCookingBarSpace } from "../../components/ContinueCookingBar";
import { DOT } from "../../components/RecipeCard";
import { Toast } from "../../components/Toast";
import { QUANTITIES, UNITS, quantityOptions } from "../../lib/pantry-options";
import { takeFlash } from "../../lib/flash";
import { usePreview } from "../../lib/dev-preview";
import { endCook, getCookSession, startCook, startTimer, updateCook } from "../../lib/cook-session";

const CATEGORY_ORDER = ["fridge", "spice", "pantry"] as const;

const CATEGORY_META: Record<string, {
  label: string;
  emptyTitle: string;
  emptyBody: string;
  addTitle: string;
}> = {
  fridge: {
    label: "Fridge",
    emptyTitle: "Nothing in the fridge yet.",
    emptyBody: "Snap a photo to add everything at once, or tap Add for one item.",
    addTitle: "Add to fridge",
  },
  spice: {
    label: "Spice rack",
    emptyTitle: "No spices yet.",
    emptyBody: "Snap a photo to add everything at once, or tap Add for one item.",
    addTitle: "Add to spice rack",
  },
  pantry: {
    label: "Pantry",
    emptyTitle: "Pantry is empty.",
    emptyBody: "Snap a photo to add everything at once, or tap Add for one item.",
    addTitle: "Add to pantry",
  },
};

/** Status is a word on the right of the row, never a badge */
const STATUS_WORD: Record<string, { label: string; color: string; strong: boolean }> = {
  fresh: { label: "Fresh", color: role.sage, strong: false },
  use_soon: { label: "Use soon", color: role.clay, strong: true },
  urgent: { label: "Use today", color: role.clay, strong: true },
  expired: { label: "Expired", color: role.muted, strong: false },
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);


export default function PantryScreen() {
  const router = useRouter();
  const { getToken, sessionId } = useAuth();
  const [items, setItems] = useState<PantryItemResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("fridge");
  const [toast, setToast] = useState("");

  // Add state
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [pickerQty, setPickerQty] = useState(1);
  const [pickerUnit, setPickerUnit] = useState("ct");
  const [adding, setAdding] = useState(false);

  // Edit state
  const [editingItem, setEditingItem] = useState<PantryItemResponse | null>(null);
  const [editQty, setEditQty] = useState(1);
  const [editUnit, setEditUnit] = useState("ct");
  const [editCategory, setEditCategory] = useState("fridge");

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const barSpace = useCookingBarSpace();
  const preview = usePreview();
  const previewRef = useRef(preview);
  previewRef.current = preview;

  const fetchItems = useCallback(async () => {
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const data = await getPantryItems(token);
      const p = previewRef.current;
      // Development previews: empty kitchen, the add and edit sheets, mid-cook
      setItems(p === "empty" ? [] : data.items);
      if (p) {
        setShowAdd(p === "add");
        if (p === "edit" && data.items[0]) openEdit(data.items[0]);
        else setEditingItem(null);
      }
      if (p === "cooking" && !getCookSession()) {
        startCook({
          title: "Lemon chicken with wilted spinach",
          description: "",
          cookTime: "35 min",
          difficulty: "Easy",
          servings: 2,
          ingredients: [],
          instructions: ["", "", "", "", ""],
        });
        updateCook({ phase: "steps", step: 3 });
        startTimer("Step 4", 402);
      }
      if (p !== "cooking" && __DEV__ && getCookSession()?.original.title === "Lemon chicken with wilted spinach" && getCookSession()?.original.description === "") endCook();
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (sessionId) fetchItems();
      // (re-run when a preview changes)
      // Coming back from a photo scan: confirm what was added and show that area
      const flash = takeFlash();
      if (flash) {
        setToast(flash.message);
        if (flash.area) setActiveTab(flash.area);
      }
    }, [fetchItems, sessionId, preview])
  );

  function openScan() {
    router.push("/kitchen-scan");
  }

  function getCategory(item: PantryItemResponse): string {
    return CATEGORY_ORDER.includes(item.category as typeof CATEGORY_ORDER[number])
      ? item.category
      : "pantry";
  }

  const filteredItems = items
    .filter((i) => getCategory(i) === activeTab)
    .sort((a, b) => {
      const ea = a.estimatedExpiry ? new Date(a.estimatedExpiry).getTime() : Infinity;
      const eb = b.estimatedExpiry ? new Date(b.estimatedExpiry).getTime() : Infinity;
      return ea - eb;
    });

  const totalItems = items.length;
  const expiredItems = items.filter((i) => i.status === "expired");

  function handleClearExpired() {
    const count = expiredItems.length;
    Alert.alert(
      `Clear ${count} expired item${count === 1 ? "" : "s"}?`,
      "This removes expired items from your fridge, pantry, and spice rack.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear",
          style: "destructive",
          onPress: async () => {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            const ids = new Set(expiredItems.map((i) => i.id));
            setItems((prev) => prev.filter((i) => !ids.has(i.id)));
            try {
              const token = await getTokenRef.current();
              if (!token) return;
              await Promise.all(expiredItems.map((i) => deletePantryItem(token, i.id, "expired")));
              setToast(`Cleared ${count} expired item${count === 1 ? "" : "s"}.`);
            } catch {
              setToast("Failed to clear some items");
              fetchItems();
            }
          },
        },
      ]
    );
  }

  async function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    setAdding(true);
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const data = await addPantryItem(token, {
        name: trimmed,
        category: activeTab,
        quantity: pickerQty,
        unit: pickerUnit,
      });
      setItems((prev) => {
        const exists = prev.find((i) => i.id === data.item.id);
        if (exists) return prev.map((i) => (i.id === data.item.id ? data.item : i));
        return [...prev, data.item];
      });
      setNewName("");
      setPickerQty(1);
      setPickerUnit("ct");
      setShowAdd(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (data.merged) {
        setToast(`Updated ${trimmed} quantity.`);
      } else if (data.duplicate) {
        Alert.alert(
          "Duplicate entry",
          `You already have ${trimmed} stored in ${data.existingUnit ?? "a different unit"}. Consider updating the existing entry to use the same unit.`,
          [{ text: "Got it" }]
        );
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "not_food") {
        // The sheet would hide the toast, so close it first
        setShowAdd(false);
        setNewName("");
        setToast(err.serverMessage ?? "That doesn't look like something you cook with.");
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to add item";
      Alert.alert("Error", msg);
    } finally {
      setAdding(false);
    }
  }

  async function handleRemove(item: PantryItemResponse) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await deletePantryItem(token, item.id, "used");
    } catch {
      fetchItems();
    }
  }

  function openEdit(item: PantryItemResponse) {
    setEditingItem(item);
    setEditQty(item.quantity ?? 1);
    setEditUnit(item.unit ?? "ct");
    setEditCategory(getCategory(item));
  }

  async function saveEdit() {
    if (!editingItem) return;
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await updatePantryItem(token, {
        id: editingItem.id,
        quantity: editQty,
        unit: editUnit,
        category: editCategory,
      });
      setItems((prev) =>
        prev.map((i) =>
          i.id === editingItem.id
            ? { ...i, quantity: editQty, unit: editUnit, category: editCategory as PantryItemResponse["category"] }
            : i
        )
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      fetchItems(); // category change can change freshness status
    } catch {
      Alert.alert("Error", "Failed to update");
    } finally {
      setEditingItem(null);
    }
  }

  function renderLeftActions(item: PantryItemResponse) {
    return (
      <Pressable style={styles.swipeAction} onPress={() => handleRemove(item)} accessibilityRole="button">
        <Text style={[text.strong, { color: role.page }]}>Remove</Text>
      </Pressable>
    );
  }

  function daysAgo(dateStr: string): string {
    const diff = Math.round((Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60 * 24));
    if (diff === 0) return "today";
    if (diff === 1) return "1 day ago";
    return `${diff} days ago`;
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.loading]}>
        <ActivityIndicator size="large" color={role.green} />
      </View>
    );
  }

  const meta = CATEGORY_META[activeTab];

  return (
    <GestureHandlerRootView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={[text.title, styles.title]} accessibilityRole="header">
            My kitchen
          </Text>
          <Button
            title="Scan"
            variant="secondary"
            compact
            icon={<Camera size={18} strokeWidth={1.8} color={role.ink} />}
            onPress={openScan}
          />
          <Button
            title="Add"
            compact
            icon={<Plus size={18} strokeWidth={2} color={role.page} />}
            onPress={() => {
              setNewName("");
              setPickerQty(1);
              setPickerUnit("ct");
              setShowAdd(true);
            }}
          />
        </View>
        <Tabs
          items={CATEGORY_ORDER.map((cat) => ({ key: cat, label: CATEGORY_META[cat].label }))}
          selected={activeTab as (typeof CATEGORY_ORDER)[number]}
          onSelect={setActiveTab}
        />
      </View>

      {/* Items */}
      {filteredItems.length === 0 ? (
        <View style={[styles.empty, { paddingBottom: space[12] + barSpace }]}>
          <Text style={[text.heading, { color: role.ink }]}>{meta?.emptyTitle}</Text>
          <Text style={[text.body, { color: role.muted }]}>{meta?.emptyBody}</Text>
          <Button title={`Snap your ${meta?.label.toLowerCase() ?? "kitchen"}`} onPress={openScan} style={styles.emptyButton} />
        </View>
      ) : (
        <FlatList
          data={filteredItems}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={[styles.listContent, { paddingBottom: space[12] + barSpace }]}
          renderItem={({ item }) => {
            const st = STATUS_WORD[item.status] ?? STATUS_WORD.fresh;
            const hasQty = item.quantity != null && item.unit;
            const detail = hasQty
              ? `${item.quantity} ${item.unit}${DOT}added ${daysAgo(item.addedAt)}`
              : item.category === "spice"
              ? "Staple"
              : `added ${daysAgo(item.addedAt)}`;
            return (
              <Swipeable renderLeftActions={() => renderLeftActions(item)} overshootLeft={false}>
                <Row
                  label={capitalize(item.name)}
                  detail={detail}
                  onPress={() => openEdit(item)}
                  trail={
                    <View style={styles.trail}>
                      <Text style={[st.strong ? text.smallStrong : text.small, { color: st.color }]}>{st.label}</Text>
                      <ChevronRight size={18} strokeWidth={1.6} color={role.muted} />
                    </View>
                  }
                />
              </Swipeable>
            );
          }}
          ListFooterComponent={
            <View style={styles.listFooter}>
              <Text style={[text.small, { color: role.muted }]}>Freshness is estimated. Trust your eyes and nose.</Text>
              {expiredItems.length > 0 && (
                <Button title={`Clear ${expiredItems.length} expired`} variant="secondary" onPress={handleClearExpired} />
              )}
            </View>
          }
        />
      )}

      {/* Add sheet */}
      <Sheet visible={showAdd} onClose={() => setShowAdd(false)} title={meta?.addTitle ?? "Add item"}>
        <View style={styles.sheetBody}>
          <Field label="Item name" placeholder="Chicken breast" value={newName} onChangeText={setNewName} autoFocus />
          <View style={styles.wheels}>
            <View style={styles.wheelCol}>
              <Text style={[text.smallStrong, { color: role.ink }]}>Quantity</Text>
              <WheelPicker label="Quantity" values={QUANTITIES} selected={pickerQty} onChange={setPickerQty} />
            </View>
            <View style={styles.wheelCol}>
              <Text style={[text.smallStrong, { color: role.ink }]}>Unit</Text>
              <WheelPicker label="Unit" values={UNITS} selected={pickerUnit} onChange={setPickerUnit} />
            </View>
          </View>
        </View>
        <View style={styles.sheetActions}>
          <Button title={adding ? "Adding..." : "Add item"} onPress={handleAdd} disabled={adding || !newName.trim()} />
          <Button title="Cancel" variant="quiet" onPress={() => setShowAdd(false)} />
        </View>
      </Sheet>

      {/* Edit sheet */}
      <Sheet
        visible={editingItem !== null}
        onClose={() => setEditingItem(null)}
        title={editingItem ? `Edit ${editingItem.name.toLowerCase()}` : "Edit"}
      >
        <View style={styles.sheetBody}>
          <View style={styles.areas}>
            {CATEGORY_ORDER.map((cat) => (
              <Chip
                key={cat}
                label={CATEGORY_META[cat].label}
                selected={editCategory === cat}
                onPress={() => setEditCategory(cat)}
                style={styles.area}
              />
            ))}
          </View>
          <View style={styles.wheels}>
            <View style={styles.wheelCol}>
              <Text style={[text.smallStrong, { color: role.ink }]}>Quantity</Text>
              {/* Includes the item's own quantity (e.g. 15 eggs from a scan) so it shows correctly */}
              <WheelPicker
                label="Quantity"
                values={quantityOptions(editingItem?.quantity ?? 1)}
                selected={editQty}
                onChange={setEditQty}
              />
            </View>
            <View style={styles.wheelCol}>
              <Text style={[text.smallStrong, { color: role.ink }]}>Unit</Text>
              <WheelPicker label="Unit" values={UNITS} selected={editUnit} onChange={setEditUnit} />
            </View>
          </View>
        </View>
        <View style={styles.sheetActions}>
          <Button title="Save" onPress={saveEdit} />
          <Button title="Cancel" variant="quiet" onPress={() => setEditingItem(null)} />
        </View>
      </Sheet>

      <Toast message={toast} visible={!!toast} onDismiss={() => setToast("")} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  loading: { justifyContent: "center", alignItems: "center" },
  header: { paddingTop: layout.screenTop, paddingHorizontal: layout.screenGutter, gap: space[3] },
  // Wraps at large text sizes, so the buttons drop below the title rather than squeezing it
  headerTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space[2] },
  title: { flexGrow: 1, flexShrink: 0, maxWidth: "100%", color: role.ink },
  listContent: { paddingHorizontal: layout.screenGutter },
  trail: { flexDirection: "row", alignItems: "center", gap: space[3] },
  // Square corners, so it sits flush with the row
  swipeAction: { backgroundColor: role.clay, justifyContent: "center", paddingHorizontal: space[6] },
  listFooter: { marginTop: space[4], gap: space[4] },
  empty: { flex: 1, justifyContent: "center", paddingHorizontal: layout.screenGutter, gap: space[2] },
  emptyButton: { marginTop: space[4] },
  sheetBody: { gap: 20 },
  areas: { flexDirection: "row", gap: space[2] },
  area: { flex: 1, paddingHorizontal: 0 },
  wheels: { flexDirection: "row", gap: space[3] },
  wheelCol: { flex: 1, gap: space[2] },
  sheetActions: { gap: 10, marginTop: 20 },
});
