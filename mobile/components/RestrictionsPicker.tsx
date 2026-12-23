import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";
import { Chip } from "./Chip";
import { PillInput } from "./PillInput";

/** The fixed dietary restriction chips, saved as preferences with type "restriction" */
export const RESTRICTIONS = [
  "Vegetarian",
  "Vegan",
  "Gluten-free",
  "Dairy-free",
  "Keto",
  "Halal",
  "Kosher",
  "Nut-free",
] as const;

interface RestrictionsPickerProps {
  /** Chosen fixed restrictions */
  selected: string[];
  onToggle: (restriction: string) => void;
  /**
   * Anything else they never eat (allergies, foods), typed under "Other". Saved with type "dislike",
   * which the server enforces as a hard rule just like the chips (lib/diet-check.ts).
   */
  others: string[];
  onAddOther: (name: string) => void;
  onRemoveOther: (name: string) => void;
}

/** Dietary restrictions: the fixed chips, plus "Other" for allergies or anything else they never eat. */
export function RestrictionsPicker({ selected, onToggle, others, onAddOther, onRemoveOther }: RestrictionsPickerProps) {
  const [otherText, setOtherText] = useState("");

  function addOther() {
    const name = otherText.trim();
    if (!name) return;
    if (!others.some((o) => o.toLowerCase() === name.toLowerCase())) onAddOther(name);
    setOtherText("");
  }

  return (
    <View style={styles.body}>
      <View style={styles.chips}>
        {RESTRICTIONS.map((item) => (
          <Chip key={item} label={item} selected={selected.includes(item)} onPress={() => onToggle(item)} />
        ))}
      </View>
      <View style={styles.other}>
        <Text style={[text.smallStrong, { color: role.ink }]}>Other</Text>
        <Text style={[text.small, { color: role.muted }]}>Allergies or anything else you never eat. Recipes always leave these out.</Text>
        <PillInput
          label="Other dietary restriction"
          value={otherText}
          onChangeText={setOtherText}
          onSubmit={addOther}
          placeholder="Shellfish, sesame, pork"
        />
        {others.length > 0 && (
          <View style={styles.chips}>
            {others.map((item) => (
              <Chip key={item} label={item} removable onPress={() => onRemoveOther(item)} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space[4] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  other: { gap: space[2] },
});
