import { StyleSheet, Text, View } from "react-native";
import { TriangleAlert } from "lucide-react-native";
import type { DietWarning } from "../../lib/api";
import { radii, role, space, text } from "../../lib/theme";

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

/** "Shrimp, peeled" → "shrimp" for the sentence */
function itemWord(ingredient: string): string {
  return ingredient.split(",")[0].trim().toLowerCase();
}

/** The second line under a flagged ingredient: "On your never-eat list", "Not vegetarian". */
export function warningDetail(warnings: DietWarning[]): string {
  const neverEat = warnings.some((w) => w.list === "never-eat");
  const restriction = warnings.find((w) => w.list === "restriction");
  if (neverEat || !restriction) return "On your never-eat list";
  return `Not ${restriction.label.toLowerCase()}`;
}

/** "Contains shrimp", "Contains shrimp and chicken broth": which list it breaks is on the ingredient's own line */
export function warningSentences(warnings: DietWarning[]): string[] {
  const items = [...new Set(warnings.map((w) => itemWord(w.ingredient)))];
  return items.length > 0 ? [`Contains ${joinWords(items)}`] : [];
}

/**
 * The diet warning: a clay-bordered note under the credit. A warning only: the recipe is
 * the person's own, so nothing is changed and saving is never blocked.
 */
export function DietWarningBox({ warnings, style }: { warnings: DietWarning[]; style?: object }) {
  const sentences = warningSentences(warnings);
  if (sentences.length === 0) return null;
  return (
    <View style={[styles.box, style]} accessibilityRole="text" accessibilityLabel={`Note: ${sentences.join(". ")}`}>
      <TriangleAlert size={22} strokeWidth={1.6} color={role.clay} />
      <View style={styles.words}>
        {sentences.map((s) => (
          <Text key={s} style={[text.strong, { color: role.ink }]}>
            {s}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: role.clay,
    backgroundColor: role.paper,
  },
  words: { flex: 1, gap: 2 },
});
