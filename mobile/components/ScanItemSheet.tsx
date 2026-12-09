import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";
import { UNITS, quantityOptions } from "../lib/pantry-options";
import type { ScanArea } from "../lib/api";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Field } from "./Field";
import { Sheet } from "./Sheet";
import { WheelPicker } from "./WheelPicker";

export interface EditableItem {
  name: string;
  quantity: number;
  unit: string;
  category: ScanArea;
}

const AREAS: Array<{ value: ScanArea; label: string }> = [
  { value: "fridge", label: "Fridge" },
  { value: "pantry", label: "Pantry" },
  { value: "spice", label: "Spice rack" },
];

interface ScanItemSheetProps {
  visible: boolean;
  title: string;
  saveLabel: string;
  initial: EditableItem; // starting values; for a new item, an empty name
  onSave: (item: EditableItem) => void;
  onCancel: () => void;
}

/** Bottom sheet for editing a scanned item, or adding one the scan missed. */
export function ScanItemSheet({ visible, title, saveLabel, initial, onSave, onCancel }: ScanItemSheetProps) {
  const [name, setName] = useState(initial.name);
  const [quantity, setQuantity] = useState(initial.quantity);
  const [unit, setUnit] = useState(initial.unit);
  const [category, setCategory] = useState<ScanArea>(initial.category);

  // Reset the fields each time the sheet opens (not on every re-render, which would wipe typing)
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (visible) {
      const start = initialRef.current;
      setName(start.name);
      setQuantity(start.quantity);
      setUnit(start.unit);
      setCategory(start.category);
    }
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={onCancel} title={title}>
      <View style={styles.body}>
        <Field
          label="Item name"
          placeholder="Chicken breast"
          value={name}
          onChangeText={setName}
          autoFocus={!initial.name}
        />
        <View style={styles.areaRow}>
          {AREAS.map((a) => (
            <Chip
              key={a.value}
              label={a.label}
              selected={category === a.value}
              onPress={() => setCategory(a.value)}
              style={styles.area}
            />
          ))}
        </View>
        <View style={styles.pickerRow}>
          <View style={styles.pickerCol}>
            <Text style={[text.smallStrong, styles.pickerLabel]}>Quantity</Text>
            <WheelPicker label="Quantity" values={quantityOptions(initial.quantity)} selected={quantity} onChange={setQuantity} />
          </View>
          <View style={styles.pickerCol}>
            <Text style={[text.smallStrong, styles.pickerLabel]}>Unit</Text>
            <WheelPicker label="Unit" values={UNITS} selected={unit} onChange={setUnit} />
          </View>
        </View>
      </View>
      <View style={styles.actions}>
        <Button
          title={saveLabel}
          onPress={() => onSave({ name: name.trim(), quantity, unit, category })}
          disabled={!name.trim()}
        />
        <Button title="Cancel" variant="quiet" onPress={onCancel} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  areaRow: { flexDirection: "row", gap: space[2] },
  area: { flex: 1, paddingHorizontal: 0 },
  pickerRow: { flexDirection: "row", gap: space[3] },
  pickerCol: { flex: 1, gap: space[2] },
  pickerLabel: { color: role.ink },
  actions: { gap: 10, marginTop: 20 },
});
