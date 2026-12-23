import { useAuth } from "@clerk/expo";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { addNotAFan } from "../lib/api";
import { role, space, text } from "../lib/theme";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Field } from "./Field";
import { Sheet } from "./Sheet";

const INGREDIENT_REASON = "Didn't like an ingredient";

const REASONS = [
  INGREDIENT_REASON,
  "Too complicated",
  "Takes too long",
  "Not a cuisine I like",
  "Too heavy",
  "Not in the mood for this",
];

/** Ingredients nobody dislikes on their own, left out of the "Which ones?" chips */
const BASICS = new Set(["salt", "black pepper", "pepper", "water", "olive oil", "vegetable oil", "oil", "cooking spray"]);

interface DislikeReasonSheetProps {
  recipeTitle: string | null;
  /** The recipe's ingredient names, offered as "Which ones?" chips */
  ingredients?: string[];
  /** Called with the combined reason, or undefined when skipped */
  onDone: (reason?: string) => void;
}

export function DislikeReasonSheet({ recipeTitle, ingredients = [], onDone }: DislikeReasonSheetProps) {
  const { getToken } = useAuth();
  const [selected, setSelected] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [details, setDetails] = useState("");

  // Reset each time the sheet opens for a new recipe
  useEffect(() => {
    if (recipeTitle) {
      setSelected([]);
      setPicked([]);
      setDetails("");
    }
  }, [recipeTitle]);

  const choices = [...new Set(ingredients.map((i) => i.toLowerCase().trim()))].filter((i) => i && !BASICS.has(i));
  const askWhich = selected.includes(INGREDIENT_REASON) && choices.length > 0;

  function toggle(reason: string) {
    setSelected((prev) =>
      prev.includes(reason) ? prev.filter((r) => r !== reason) : [...prev, reason]
    );
  }

  function togglePicked(name: string) {
    setPicked((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  }

  function submit() {
    const which = askWhich ? picked : [];
    const parts = selected.map((r) => (r === INGREDIENT_REASON && which.length > 0 ? `Didn't like: ${which.join(", ")}` : r));
    if (details.trim()) parts.push(`"${details.trim()}"`);
    // Picked ingredients join their "Not a fan of" list (editable in Profile); a failed save doesn't block the rating
    if (which.length > 0) {
      getToken()
        .then((token) => (token ? addNotAFan(token, which) : undefined))
        .catch(() => {});
    }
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
        {askWhich ? (
          <View style={styles.which}>
            <Text style={[text.smallStrong, { color: role.ink }]}>Which ones?</Text>
            <View style={styles.chips}>
              {choices.map((name) => (
                <Chip key={name} label={name} selected={picked.includes(name)} onPress={() => togglePicked(name)} />
              ))}
            </View>
            <Text style={[text.small, { color: role.muted }]}>We'll go easy on these. You can change this in Profile.</Text>
          </View>
        ) : null}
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
  which: { gap: space[2] },
  actions: { gap: 10, marginTop: 20 },
});
