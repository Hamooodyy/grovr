import { useAuth } from "@clerk/expo";
import { useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import { Alert, StyleSheet, Text, View } from "react-native";
import { deletePantryItem, updatePantryItem, type PantryItemResponse } from "../lib/api";
import { KITCHEN_AREAS, UNITS, quantityOptions } from "../lib/pantry-options";
import { role, space, text } from "../lib/theme";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Sheet } from "./Sheet";
import { WheelPicker } from "./WheelPicker";

interface PantryEditSheetProps {
  /** The item being edited; null keeps the sheet closed */
  item: PantryItemResponse | null;
  onClose: () => void;
  /** Called with the saved item after the server accepts the change */
  onSaved: (item: PantryItemResponse) => void;
  /** Optional line under the title, e.g. "This recipe uses 2 cup" */
  hint?: string;
  /** Called after "Tossed it" removes the item */
  onRemoved?: (item: PantryItemResponse) => void;
}

/**
 * Edit a kitchen item's area, quantity and unit. For an item that's due soon or past its date,
 * it first asks "Still good?" so one tap fixes the estimate or removes it.
 * Used by the Kitchen tab, Home's Use soon rows, and recipe detail ("Units don't match. Tap to fix.").
 */
export function PantryEditSheet({ item, onClose, onSaved, hint, onRemoved }: PantryEditSheetProps) {
  // Keep showing the last item while the sheet slides away after closing
  const last = useRef(item);
  const prev = useRef(item);
  const opens = useRef(0);
  if (item && item !== prev.current) opens.current += 1; // each opening gets a fresh form
  prev.current = item;
  if (item) last.current = item;
  const shown = item ?? last.current;

  return (
    <Sheet visible={item !== null} onClose={onClose} title={shown ? `Edit ${shown.name.toLowerCase()}` : "Edit"}>
      {/* A new key per opening, so the form starts from this item's values on its very first render:
          the wheels open already on the right row instead of jumping there a moment later */}
      {shown ? <EditForm key={opens.current} item={shown} onClose={onClose} onSaved={onSaved} hint={hint} onRemoved={onRemoved} /> : null}
    </Sheet>
  );
}

function areaOf(item: PantryItemResponse): string {
  return KITCHEN_AREAS.some((a) => a.key === item.category) ? (item.category as string) : "pantry";
}

/** "Wednesday" within a week, else "Dec 28" */
function dayLabel(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  const days = (date.getTime() - Date.now()) / (24 * 60 * 60 * 1000);
  if (days < 0) return null;
  if (days < 1) return "today";
  if (days < 7) return date.toLocaleDateString(undefined, { weekday: "long" });
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function EditForm({ item, onClose, onSaved, hint, onRemoved }: PantryEditSheetProps & { item: PantryItemResponse }) {
  const { getToken } = useAuth();
  const [qty, setQty] = useState(item.quantity ?? 1);
  const [unit, setUnit] = useState(item.unit ?? "ct");
  const [category, setCategory] = useState(() => areaOf(item));
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await updatePantryItem(token, { id: item.id, quantity: qty, unit, category });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved(res.item ?? { ...item, quantity: qty, unit, category: category as PantryItemResponse["category"] });
    } catch {
      Alert.alert("Error", "Failed to update");
    } finally {
      setSaving(false);
      onClose();
    }
  }

  // "Still good": they checked, so the date moves out. "Tossed it": it's gone.
  async function stillGood() {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await updatePantryItem(token, { id: item.id, stillGood: true });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (res.item) onSaved(res.item);
    } catch {
      Alert.alert("Error", "Failed to update");
    } finally {
      setSaving(false);
      onClose();
    }
  }

  async function tossed() {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      await deletePantryItem(token, item.id, "tossed");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onRemoved?.(item);
    } catch {
      Alert.alert("Error", "Failed to update");
    } finally {
      setSaving(false);
      onClose();
    }
  }

  // Has to be kept cold but is stored elsewhere: one tap moves it (its date is recalculated for the fridge)
  const misplaced = item.belongsIn === "fridge" && item.category !== "fridge";
  async function moveToFridge() {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) return;
      const res = await updatePantryItem(token, { id: item.id, category: "fridge" });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved(res.item ?? { ...item, category: "fridge", belongsIn: null });
    } catch {
      Alert.alert("Error", "Failed to update");
    } finally {
      setSaving(false);
      onClose();
    }
  }

  const due = item.status !== "fresh";
  const when = dayLabel(item.estimatedExpiry);
  const dueLine =
    item.status === "expired"
      ? "This is probably past its best."
      : when === "today"
        ? "This is probably at its best until today."
        : when
          ? `This is probably at its best until ${when}.`
          : "This should be used soon.";

  return (
    <>
      <View style={styles.body}>
        {hint ? <Text style={[text.small, { color: role.muted }]}>{hint}</Text> : null}
        {misplaced ? (
          <View style={styles.check}>
            <Text style={[text.body, { color: role.ink }]}>
              {item.name.charAt(0).toUpperCase() + item.name.slice(1)} is usually kept in the fridge.
            </Text>
            <Button title="Move to fridge" variant="secondary" onPress={moveToFridge} disabled={saving} />
          </View>
        ) : null}
        {due && !misplaced ? (
          <View style={styles.check}>
            <Text style={[text.body, { color: role.ink }]}>{dueLine} Is it still good?</Text>
            <View style={styles.checkButtons}>
              <Button title="Still good" variant="secondary" onPress={stillGood} disabled={saving} style={styles.checkButton} />
              <Button title="Tossed it" variant="secondary" onPress={tossed} disabled={saving} style={styles.checkButton} />
            </View>
            <Text style={[text.small, { color: role.muted }]}>Estimated freshness, not a safety date.</Text>
          </View>
        ) : null}
        <View style={styles.areas}>
          {KITCHEN_AREAS.map((area) => (
            <Chip
              key={area.key}
              label={area.label}
              selected={category === area.key}
              onPress={() => setCategory(area.key)}
              style={styles.area}
            />
          ))}
        </View>
        <View style={styles.wheels}>
          <View style={styles.wheelCol}>
            <Text style={[text.smallStrong, { color: role.ink }]}>Quantity</Text>
            {/* Includes the item's own quantity (e.g. 15 eggs from a scan) so it shows correctly */}
            <WheelPicker label="Quantity" values={quantityOptions(item.quantity ?? 1)} selected={qty} onChange={setQty} />
          </View>
          <View style={styles.wheelCol}>
            <Text style={[text.smallStrong, { color: role.ink }]}>Unit</Text>
            <WheelPicker label="Unit" values={UNITS} selected={unit} onChange={setUnit} />
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <Button title={saving ? "Saving..." : "Save"} onPress={save} disabled={saving} />
        <Button title="Cancel" variant="quiet" onPress={onClose} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  check: { gap: space[3] },
  checkButtons: { flexDirection: "row", gap: space[3] },
  checkButton: { flex: 1 },
  areas: { flexDirection: "row", gap: space[2] },
  area: { flex: 1, paddingHorizontal: 0 },
  wheels: { flexDirection: "row", gap: space[3] },
  wheelCol: { flex: 1, gap: space[2] },
  actions: { gap: 10, marginTop: 20 },
});
