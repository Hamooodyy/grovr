import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "../lib/theme";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Field } from "./Field";
import { Sheet } from "./Sheet";

const REASONS = [
  "Didn't like an ingredient",
  "Too complicated",
  "Takes too long",
  "Not a cuisine I like",
  "Too heavy",
  "Not in the mood for this",
];

interface DislikeReasonSheetProps {
  recipeTitle: string | null;
  /** Called with the combined reason, or undefined when skipped */
  onDone: (reason?: string) => void;
}

export function DislikeReasonSheet({ recipeTitle, onDone }: DislikeReasonSheetProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [details, setDetails] = useState("");

  // Reset each time the sheet opens for a new recipe
  useEffect(() => {
    if (recipeTitle) {
      setSelected([]);
      setDetails("");
    }
  }, [recipeTitle]);

  function toggle(reason: string) {
    setSelected((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  }

  function submit() {
    const parts = [...selected];
    if (details.trim()) parts.push(`"${details.trim()}"`);
    onDone(parts.length > 0 ? parts.join("; ") : undefined);
  }

  const hasInput = selected.length > 0 || details.trim().length > 0;

  return (
    <Sheet visible={recipeTitle !== null} onClose={() => onDone()} title="What didn't work?">
      <View style={styles.body}>
        <View style={styles.chips}>
          {REASONS.map((reason) => (
            <Chip key={reason} label={reason} selected={selected.includes(reason)} onPress={() => toggle(reason)} />
          ))}
        </View>
        <Field
          label="Tell us more"
          placeholder="No mushrooms"
          value={details}
          onChangeText={setDetails}
          maxLength={200}
          returnKeyType="done"
        />
      </View>
      <View style={styles.actions}>
        <Button title="Submit" onPress={submit} disabled={!hasInput} />
        <Button title="Skip" variant="quiet" onPress={() => onDone()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  actions: { gap: 10, marginTop: 20 },
});
