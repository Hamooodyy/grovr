import { StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Field } from "./Field";

interface PillInputProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  buttonLabel?: string;
  /** Read aloud; the box has no visible label */
  label?: string;
}

/** A box and an Add button side by side, for building a list one item at a time. */
export function PillInput({ value, onChangeText, onSubmit, placeholder, buttonLabel = "Add", label = "Add an item" }: PillInputProps) {
  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <Field
          label={label}
          hideLabel
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit}
          placeholder={placeholder}
          returnKeyType="done"
          submitBehavior="submit"
        />
      </View>
      <Button title={buttonLabel} variant="secondary" onPress={onSubmit} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  field: { flex: 1 },
});
