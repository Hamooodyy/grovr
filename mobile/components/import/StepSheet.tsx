import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { inputFix } from "../../lib/theme";
import { Button } from "../Button";
import { Field } from "../Field";
import { Sheet } from "../Sheet";

interface StepSheetProps {
  visible: boolean;
  /** 1-based; null for a new step */
  number: number | null;
  initial: string;
  onSave: (step: string) => void;
  onRemove: () => void;
  onCancel: () => void;
}

/** Edit a step ("Step 3") or add one ("New step") on Check the recipe. */
export function StepSheet({ visible, number, initial, onSave, onRemove, onCancel }: StepSheetProps) {
  const [step, setStep] = useState("");
  const initialRef = useRef(initial);
  initialRef.current = initial;
  useEffect(() => {
    if (visible) setStep(initialRef.current);
  }, [visible]);

  return (
    <Sheet visible={visible} onClose={onCancel} title={number ? `Step ${number}` : "New step"}>
      <Field
        label="Step"
        hideLabel
        placeholder="Melt the butter in a pan."
        value={step}
        onChangeText={setStep}
        multiline
        autoFocus={number === null}
        inputStyle={styles.field}
      />
      <View style={styles.actions}>
        <Button title="Save" onPress={() => onSave(step.trim())} disabled={!step.trim()} />
        {number ? <Button title="Remove step" variant="danger" onPress={onRemove} /> : null}
        <Button title="Cancel" variant="quiet" onPress={onCancel} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  field: { height: undefined, minHeight: 120, textAlignVertical: "top", paddingTop: 14 - inputFix.wrapShift, paddingBottom: 14 + inputFix.wrapShift },
  actions: { gap: 10, marginTop: 20 },
});
