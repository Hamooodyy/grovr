import { useAuth } from "@clerk/expo";
import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, LayoutAnimation, Pressable, RefreshControl, SectionList, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { Swipeable, GestureHandlerRootView } from "react-native-gesture-handler";
import { Check, Plus } from "lucide-react-native";
import {
  getShoppingList,
  addToShoppingList,
  addPantryItem,
  toggleShoppingItem,
  deleteShoppingItem,
  type ShoppingListItem,
  ApiError,
} from "../../lib/api";
import { layout, motion, role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { CheckRow } from "../../components/CheckRow";
import { LeavingRow, leaveDuration } from "../../components/LeavingRow";
import { Field } from "../../components/Field";
import { Sheet } from "../../components/Sheet";
import { WheelPicker } from "../../components/WheelPicker";
import { useCookingBarSpace } from "../../components/ContinueCookingBar";
import { usePreview } from "../../lib/dev-preview";
import { useLiveRefresh } from "../../lib/live-refresh";
import { useHouseholdMembers } from "../../lib/use-household";
import { memberFirstName, sharedWith } from "../../components/household/names";

// Development previews only: the list in the design
const SAMPLE: ShoppingListItem[] = [
  ["Milk", "0.5", "gallon", true, null],
  ["Olive oil", "1", "ct", false, null],
  ["Bananas", "1", "bunch", false, null],
  ["Lemons", "2", "ct", true, "Lemon chicken with wilted spinach"],
  ["Chicken stock", "1", "cup", true, "Lemon chicken with wilted spinach"],
  ["Cremini mushrooms", "8", "oz", false, "Mushroom and thyme pasta"],
  ["Fresh thyme", "1", "bunch", false, "Mushroom and thyme pasta"],
].map(([name, quantity, unit, checked, recipeTitle], i) => ({
  id: -1 - i,
  name: name as string,
  quantity: quantity as string,
  unit: unit as string,
  checked: checked as boolean,
  recipeTitle: recipeTitle as string | null,
  createdAt: "",
}));
import { Toast } from "../../components/Toast";

const QUANTITIES = [
  0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32, 48, 64,
];
const UNITS = [
  "ct",
  "oz", "lbs", "g",
  "tsp", "tbsp", "cup", "fl oz", "pint", "quart", "gallon", "mL", "L",
  "clove", "slice", "can", "stick", "head", "sprig",
  "dozen", "bunch",
];

export default function ShopScreen() {
  const router = useRouter();
  const { getToken, sessionId } = useAuth();
  const [items, setItems] = useState<ShoppingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [pickerQty, setPickerQty] = useState(1);
  const [pickerUnit, setPickerUnit] = useState("ct");
  const [adding, setAdding] = useState(false);
  const [toast, setToast] = useState("");
  // Rows on their way to the kitchen, in list order (they animate out, then leave the list)
  const [leaving, setLeaving] = useState<number[]>([]);
  const reducedMotion = useReducedMotion();

  // "All done" modal state
  const [doneSection, setDoneSection] = useState<{ items: ShoppingListItem[]; isRecipe: boolean } | null>(null);

  // "Bought extra?" modal state
  const [extraItem, setExtraItem] = useState<ShoppingListItem | null>(null);
  const [boughtQty, setBoughtQty] = useState(1);
  const [boughtUnit, setBoughtUnit] = useState("ct");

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
      const data = await getShoppingList(token);
      const p = previewRef.current;
      if (!p) {
        setItems(data.items);
        return;
      }
      // Development previews: the design's list, empty, and each sheet
      setItems(p === "empty" ? [] : SAMPLE);
      setShowAdd(p === "add");
      if (p === "extra") openBoughtExtra(SAMPLE[4]);
      else setExtraItem(null);
      setDoneSection(p === "done" ? { items: SAMPLE.slice(3, 5), isRecipe: true } : null);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  }, []);

  // Shared household: "Shared with Sam", "Added by Sam", and others' changes every 10 seconds
  const { members, others } = useHouseholdMembers();
  const { refreshing, onRefresh } = useLiveRefresh(
    fetchItems,
    leaving.length > 0 || showAdd || !!extraItem || !!doneSection
  );
  const addedBy = (item: ShoppingListItem): string | undefined => {
    if (item.addedByProfileId == null) return undefined;
    const who = members.find((m) => m.profileId === item.addedByProfileId);
    return who && !who.isMe ? `Added by ${memberFirstName(who)}` : undefined;
  };
  const sharedLine = sharedWith(others);

  useFocusEffect(
    useCallback(() => {
      if (sessionId) fetchItems();
    }, [fetchItems, sessionId, preview])
  );

  const CATEGORY_LABELS: Record<string, string> = {
    fridge: "Fridge",
    spice: "Spice rack",
    pantry: "Pantry",
  };

  async function handleToggle(item: ShoppingListItem) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newChecked = !item.checked;
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, checked: newChecked } : i))
    );
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await toggleShoppingItem(token, item.id, newChecked);
    } catch {
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, checked: !newChecked } : i))
      );
    }
  }

  async function handleDelete(item: ShoppingListItem) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await deleteShoppingItem(token, item.id);
    } catch {
      fetchItems();
    }
  }

  async function handleAdd() {
    const trimmed = newName.trim();
    if (!trimmed) return;
    // Dedupe
    if (items.some((i) => i.name.toLowerCase() === trimmed.toLowerCase())) {
      setNewName("");
      return;
    }
    setAdding(true);
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const data = await addToShoppingList(token, [
        { name: trimmed, quantity: String(pickerQty), unit: pickerUnit },
      ]);
      setItems((prev) => [...prev, ...data.items]);
      setNewName("");
      setPickerQty(1);
      setPickerUnit("ct");
      setShowAdd(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (err instanceof ApiError && err.code === "not_food") {
        // The sheet would hide the toast, so close it first
        setShowAdd(false);
        setNewName("");
        setToast(err.serverMessage ?? "That doesn't look like something you cook with.");
      }
    } finally {
      setAdding(false);
    }
  }

  // All items checked in a section — prompt for intent
  function handleSectionComplete(sectionTitle: string, isRecipe: boolean) {
    const sectionItems = isRecipe
      ? items.filter((i) => i.recipeTitle === sectionTitle)
      : items.filter((i) => !i.recipeTitle);

    setDoneSection({ items: sectionItems, isRecipe });
  }

  // "Just bought" — add items to kitchen, clear section
  /** Rows slide out toward the kitchen one after another, then the rest of the list closes the gap */
  function removeRowsToKitchen(ids: number[]) {
    const remove = () => {
      if (!reducedMotion) LayoutAnimation.configureNext(LayoutAnimation.create(motion.exit, "easeInEaseOut", "opacity"));
      setItems((prev) => prev.filter((i) => !ids.includes(i.id)));
      setLeaving([]);
    };
    if (reducedMotion || ids.length === 0) {
      remove();
      return;
    }
    setLeaving(ids);
    setTimeout(remove, leaveDuration(ids.length));
  }

  async function addItemsToKitchenAndClear(sectionItems: ShoppingListItem[]) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    removeRowsToKitchen(sectionItems.map((i) => i.id));
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      // Add all to kitchen in parallel
      const results = await Promise.all(
        sectionItems.map((i) => {
          const qty = i.quantity ? parseFloat(i.quantity) : 1;
          return addPantryItem(token, {
            name: i.name,
            quantity: isNaN(qty) ? 1 : qty,
            unit: i.unit || "ct",
          });
        })
      );
      // Delete from shopping list
      await Promise.all(sectionItems.map((i) => deleteShoppingItem(token, i.id)));

      const duplicates = results.filter((r) => r.duplicate);
      if (duplicates.length > 0) {
        const names = duplicates.map((_, idx) => sectionItems[results.indexOf(_)].name).join(", ");
        setToast(`Added to kitchen. ${names} stored in different units.`);
      } else {
        setToast("Added to kitchen");
      }
    } catch {
      fetchItems();
    }
  }

  // "Bought & cooked" — bought and used right away, so the kitchen doesn't change; just clear the section
  async function handleBoughtAndCooked(sectionItems: ShoppingListItem[]) {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const ids = new Set(sectionItems.map((i) => i.id));
    setItems((prev) => prev.filter((i) => !ids.has(i.id)));
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      // Delete from shopping list
      await Promise.all(sectionItems.map((i) => deleteShoppingItem(token, i.id)));
      setToast("Done. Enjoy your meal.");
    } catch {
      fetchItems();
    }
  }

  // "Bought extra?" — open modal to log total quantity bought
  function openBoughtExtra(item: ShoppingListItem) {
    const qty = item.quantity ? parseFloat(item.quantity) : 1;
    setBoughtQty(isNaN(qty) ? 1 : qty);
    setBoughtUnit(item.unit || "ct");
    setExtraItem(item);
  }

  async function handleBoughtExtra() {
    if (!extraItem) return;
    const recipeQty = extraItem.quantity ? parseFloat(extraItem.quantity) : 0;
    const extra = boughtQty - (isNaN(recipeQty) ? 0 : recipeQty);
    if (extra <= 0) {
      setExtraItem(null);
      return;
    }
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const result = await addPantryItem(token, {
        name: extraItem.name,
        quantity: extra,
        unit: boughtUnit,
      });
      const cat = result.item.category;
      const label = CATEGORY_LABELS[cat] ?? "Kitchen";
      setToast(`${extra} ${boughtUnit} extra added to ${label}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      setToast("Failed to save extra");
    } finally {
      setExtraItem(null);
    }
  }

  // Group by recipe title — preserve original order
  const sections = (() => {
    const groups: Record<string, ShoppingListItem[]> = {};
    const ungrouped: ShoppingListItem[] = [];
    for (const item of items) {
      if (item.recipeTitle) {
        if (!groups[item.recipeTitle]) groups[item.recipeTitle] = [];
        groups[item.recipeTitle].push(item);
      } else {
        ungrouped.push(item);
      }
    }
    const result: Array<{ title: string; isRecipe: boolean; data: ShoppingListItem[] }> = [];
    if (ungrouped.length > 0) result.push({ title: "General grocery", isRecipe: false, data: ungrouped });
    for (const [title, data] of Object.entries(groups)) {
      result.push({ title, isRecipe: true, data });
    }
    return result;
  })();

  const checkedCount = items.filter((i) => i.checked).length;
  const totalCount = items.length;

  function renderLeftActions(item: ShoppingListItem) {
    return (
      <Pressable style={styles.swipeAction} onPress={() => handleDelete(item)} accessibilityRole="button">
        <Text style={[text.strong, { color: role.page }]}>Remove</Text>
      </Pressable>
    );
  }

  function renderItem({ item }: { item: ShoppingListItem }) {
    const amount =
      item.quantity && item.unit ? `${item.quantity} ${item.unit}` : item.quantity ? item.quantity : undefined;
    const order = leaving.indexOf(item.id);
    return (
      <LeavingRow leaving={order !== -1} order={order}>
        <Swipeable renderLeftActions={() => renderLeftActions(item)} overshootLeft={false}>
          <CheckRow
            label={item.name.charAt(0).toUpperCase() + item.name.slice(1)}
            amount={amount}
            checked={item.checked}
            onToggle={() => handleToggle(item)}
            detail={addedBy(item)}
            trail={<Button title="Add more" variant="secondary" small onPress={() => openBoughtExtra(item)} />}
          />
        </Swipeable>
      </LeavingRow>
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.loading]}>
        <ActivityIndicator size="large" color={role.green} />
      </View>
    );
  }

  const wheels = (qty: number, setQty: (q: number) => void, unit: string, setUnit: (u: string) => void) => (
    <View style={styles.wheels}>
      <View style={styles.wheelCol}>
        <Text style={[text.smallStrong, { color: role.ink }]}>Quantity</Text>
        <WheelPicker label="Quantity" values={QUANTITIES} selected={qty} onChange={setQty} />
      </View>
      <View style={styles.wheelCol}>
        <Text style={[text.smallStrong, { color: role.ink }]}>Unit</Text>
        <WheelPicker label="Unit" values={UNITS} selected={unit} onChange={setUnit} />
      </View>
    </View>
  );

  return (
    <GestureHandlerRootView style={styles.container}>
      <View style={styles.header}>
        <View style={styles.titleWrap}>
          <Text style={[text.title, { color: role.ink }]} accessibilityRole="header">
            My list
          </Text>
          {sharedLine ? <Text style={[text.small, { color: role.muted }]}>{sharedLine}</Text> : null}
        </View>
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

      {items.length === 0 ? (
        <View style={[styles.empty, { paddingBottom: space[12] + space[6] + barSpace }]}>
          <Text style={[text.heading, { color: role.ink }]}>Your list is empty</Text>
          <Text style={[text.body, { color: role.muted }]}>Add items or pull missing ingredients from a recipe.</Text>
          <Button title="Browse recipes" onPress={() => router.push("/(tabs)/recipes")} style={styles.emptyButton} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          // Redraw rows when some start leaving (their animation runs) or the household loads ("Added by")
          extraData={[leaving, members]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={role.green} />}
          stickySectionHeadersEnabled={false}
          renderSectionHeader={({ section }) => {
            const allChecked = section.data.length > 0 && section.data.every((i) => i.checked);
            return (
              <View style={styles.sectionHeader}>
                <Text style={[text.heading, styles.sectionTitle]} accessibilityRole="header">
                  {section.title}
                </Text>
                {allChecked && (
                  <Button
                    title={section.isRecipe ? "All done" : "Add to kitchen"}
                    compact
                    icon={<Check size={18} strokeWidth={2} color={role.page} />}
                    onPress={() => handleSectionComplete(section.title, section.isRecipe)}
                  />
                )}
              </View>
            );
          }}
          renderSectionFooter={() => <View style={styles.sectionGap} />}
          ListFooterComponent={
            checkedCount > 0 ? (
              // Checked items are bought, so they go to the kitchen (swipe an item away to remove it without adding)
              <Button
                title={`Add ${checkedCount} to kitchen`}
                variant="secondary"
                onPress={() => addItemsToKitchenAndClear(items.filter((i) => i.checked))}
              />
            ) : null
          }
          contentContainerStyle={[styles.listContent, { paddingBottom: space[12] + barSpace }]}
        />
      )}

      {/* Add item */}
      <Sheet visible={showAdd} onClose={() => setShowAdd(false)} title="Add to list">
        <View style={styles.sheetBody}>
          <Field label="Item name" placeholder="Milk" value={newName} onChangeText={setNewName} autoFocus />
          {wheels(pickerQty, setPickerQty, pickerUnit, setPickerUnit)}
        </View>
        <View style={styles.sheetActions}>
          <Button title={adding ? "Adding..." : "Add item"} onPress={handleAdd} disabled={adding || !newName.trim()} />
          <Button title="Cancel" variant="quiet" onPress={() => setShowAdd(false)} />
        </View>
      </Sheet>

      {/* Bought extra */}
      <Sheet
        visible={extraItem !== null}
        onClose={() => setExtraItem(null)}
        title={`How much ${extraItem?.name.toLowerCase() ?? ""} do you need?`}
      >
        <View style={styles.sheetBody}>
          {extraItem?.recipeTitle ? (
            <Text style={[text.small, styles.sheetSentence, styles.underTitle]}>
              Recipe calls for {extraItem?.quantity ?? "?"} {extraItem?.unit ?? ""}. Any extra will be added to your kitchen.
            </Text>
          ) : null}
          {wheels(boughtQty, setBoughtQty, boughtUnit, setBoughtUnit)}
        </View>
        <View style={styles.sheetActions}>
          <Button title="Save" onPress={handleBoughtExtra} />
          <Button title="Cancel" variant="quiet" onPress={() => setExtraItem(null)} />
        </View>
      </Sheet>

      {/* All done */}
      <Sheet visible={doneSection !== null} onClose={() => setDoneSection(null)} title="All done">
        <Text style={[text.body, styles.sheetSentence, styles.underTitle]}>
          {doneSection?.isRecipe ? "Did you already cook this, or just stocking up?" : "Add these to your kitchen?"}
        </Text>
        <View style={styles.sheetActions}>
          {doneSection?.isRecipe ? (
            <>
              <Button
                title="Just bought"
                onPress={() => {
                  if (doneSection) addItemsToKitchenAndClear(doneSection.items);
                  setDoneSection(null);
                }}
              />
              <Button
                title="Bought and cooked"
                variant="secondary"
                onPress={() => {
                  if (doneSection) handleBoughtAndCooked(doneSection.items);
                  setDoneSection(null);
                }}
              />
            </>
          ) : (
            <>
              <Button
                title="Add to kitchen"
                onPress={() => {
                  if (doneSection) addItemsToKitchenAndClear(doneSection.items);
                  setDoneSection(null);
                }}
              />
              <Button title="Not now" variant="quiet" onPress={() => setDoneSection(null)} />
            </>
          )}
        </View>
      </Sheet>

      <Toast message={toast} visible={!!toast} onDismiss={() => setToast("")} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  loading: { justifyContent: "center", alignItems: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: layout.screenTop,
    paddingHorizontal: layout.screenGutter,
    paddingBottom: space[6],
  },
  title: { flex: 1, color: role.ink },
  titleWrap: { flex: 1, gap: 2 },
  listContent: { paddingHorizontal: layout.screenGutter },
  sectionHeader: {
    minHeight: 52, // 44 for the heading or button, plus 8 below
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    paddingBottom: space[2],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  sectionTitle: { flex: 1, color: role.ink },
  sectionGap: { height: space[6] },
  // Square corners, so it sits flush with the row
  swipeAction: { backgroundColor: role.clay, justifyContent: "center", paddingHorizontal: space[6] },
  empty: { flex: 1, justifyContent: "center", paddingHorizontal: layout.screenGutter, gap: space[2] },
  emptyButton: { marginTop: space[4] },
  sheetBody: { gap: 20 },
  sheetSentence: { color: role.muted },
  underTitle: { marginTop: -12 }, // one sentence right under the sheet title
  wheels: { flexDirection: "row", gap: space[3] },
  wheelCol: { flex: 1, gap: space[2] },
  sheetActions: { gap: 10, marginTop: 20 },
});
