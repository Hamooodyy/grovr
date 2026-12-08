import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Picker } from "@react-native-picker/picker";
import { colors, fonts, radii, type as typ, layout } from "../lib/theme";
import { UNITS, quantityOptions } from "../lib/pantry-options";
import type { ScanArea } from "../lib/api";
import { Button } from "./Button";
import { Chip } from "./Chip";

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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.backdrop} onPress={onCancel} />
        <View style={styles.content}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <TextInput
            style={styles.input}
            placeholder="Item name (e.g. chicken breast)"
            placeholderTextColor={colors.neutral[500]}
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
              />
            ))}
          </View>
          <View style={styles.pickerRow}>
            <View style={styles.pickerCol}>
              <Text style={styles.pickerLabel}>Qty</Text>
              <Picker
                selectedValue={quantity}
                onValueChange={setQuantity}
                style={styles.picker}
                itemStyle={styles.pickerItem}
              >
                {quantityOptions(initial.quantity).map((q) => (
                  <Picker.Item key={q} label={String(q)} value={q} />
                ))}
              </Picker>
            </View>
            <View style={styles.pickerCol}>
              <Text style={styles.pickerLabel}>Unit</Text>
              <Picker
                selectedValue={unit}
                onValueChange={setUnit}
                style={styles.picker}
                itemStyle={styles.pickerItem}
              >
                {UNITS.map((u) => (
                  <Picker.Item key={u} label={u} value={u} />
                ))}
              </Picker>
            </View>
          </View>
          <View style={styles.actions}>
            <Button
              title={saveLabel}
              onPress={() => onSave({ name: name.trim(), quantity, unit, category })}
              disabled={!name.trim()}
            />
            <Button title="Cancel" variant="secondary" onPress={onCancel} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  content: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingBottom: 40,
    paddingHorizontal: layout.screenGutter,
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
  title: {
    ...typ.h4,
    color: colors.text,
    marginBottom: 12,
  },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.text,
    marginBottom: 12,
  },
  areaRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 4,
  },
  pickerRow: {
    flexDirection: "row",
    gap: 12,
  },
  pickerCol: {
    flex: 1,
    alignItems: "center",
  },
  pickerLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.neutral[600],
    marginBottom: 4,
  },
  picker: {
    width: "100%",
    height: 150,
  },
  pickerItem: {
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.text,
  },
  actions: {
    gap: 8,
    marginTop: 8,
  },
});
