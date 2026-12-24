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

/** "Has shrimp, which is on your never-eat list" / "Has chicken broth, which isn't vegetarian" */
export function warningSentences(warnings: DietWarning[]): string[] {
  const sentences: string[] = [];
  const neverEat = [...new Set(warnings.filter((w) => w.list === "never-eat").map((w) => itemWord(w.ingredient)))];
  if (neverEat.length > 0) {
    sentences.push(`Has ${joinWords(neverEat)}, which ${neverEat.length > 1 ? "are" : "is"} on your never-eat list`);
  }
  const byRestriction = new Map<string, Set<string>>();
  for (const w of warnings.filter((x) => x.list === "restriction")) {
    byRestriction.set(w.label, (byRestriction.get(w.label) ?? new Set()).add(itemWord(w.ingredient)));
  }
  for (const [label, items] of byRestriction) {
    sentences.push(`Has ${joinWords([...items])}, which ${items.size > 1 ? "aren't" : "isn't"} ${label.toLowerCase()}`);
  }
  return sentences;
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
