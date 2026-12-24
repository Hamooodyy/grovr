import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../../lib/theme";
import { UNITS } from "../../lib/pantry-options";
import type { ImportedIngredient } from "../../lib/api";
import { Button } from "../Button";
import { Chip } from "../Chip";
import { Field } from "../Field";
import { Sheet } from "../Sheet";
import { amountText, amountValue } from "./amounts";

// The common ones first, then the rest scrolling sideways
const COMMON = ["tsp", "tbsp", "cup", "oz", "ct"];
const UNIT_ORDER = [...COMMON, ...UNITS.filter((u) => !COMMON.includes(u))];

interface IngredientSheetProps {
  visible: boolean;
  /** null: adding a new ingredient */
  initial: ImportedIngredient | null;
  onSave: (ingredient: ImportedIngredient) => void;
  onRemove: () => void;
  onCancel: () => void;
}

/** Edit ingredient / Add ingredient on Check the recipe. Saving an edited amount drops its estimated mark. */
export function IngredientSheet({ visible, initial, onSave, onRemove, onCancel }: IngredientSheetProps) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState("ct");

  // Reset each time the sheet opens, not on every render (which would wipe typing)
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (!visible) return;
    const start = initialRef.current;
    setName(start?.name ?? "");
    setAmount(start ? amountText(start.quantity) : "");
    setUnit(start?.unit ?? "ct");
  }, [visible]);

  const value = amountValue(amount);
  const canSave = !!name.trim() && value !== null;

  function save() {
    if (!canSave || value === null) return;
    const start = initialRef.current;
    // The mark stays only if nothing about the amount changed
    const sameAmount = !!start && start.quantity === value && start.unit === unit;
    onSave({ name: name.trim(), quantity: value, unit, estimated: sameAmount ? start.estimated : false });
  }

  return (
    <Sheet visible={visible} onClose={onCancel} title={initial ? "Edit ingredient" : "Add ingredient"}>
      <View style={styles.body}>
        <Field label="Name" placeholder="Brown sugar" value={name} onChangeText={setName} autoFocus={!initial} />
        <Field
          label="Amount"
          placeholder="1/2"
          value={amount}
          onChangeText={setAmount}
          keyboardType="numbers-and-punctuation"
          error={amount.trim() && value === null ? "Type an amount like 2, 1/2 or 1 1/2." : undefined}
        />
        <View style={styles.unit}>
          <Text style={[text.smallStrong, { color: role.ink }]}>Unit</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.units} keyboardShouldPersistTaps="handled">
            {UNIT_ORDER.map((u) => (
              <Chip key={u} label={u} selected={unit === u} onPress={() => setUnit(u)} style={styles.unitChip} />
            ))}
          </ScrollView>
        </View>
      </View>
      <View style={styles.actions}>
        <Button title="Save" onPress={save} disabled={!canSave} />
        {initial ? <Button title="Remove ingredient" variant="danger" onPress={onRemove} /> : null}
        <Button title="Cancel" variant="quiet" onPress={onCancel} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  unit: { gap: space[2] },
  units: { gap: space[2] },
  unitChip: { minWidth: 62 },
  actions: { gap: 10, marginTop: 20 },
});
