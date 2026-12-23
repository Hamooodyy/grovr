import { Pressable, StyleSheet, Text, View } from "react-native";
import { layout, role, space, text } from "../lib/theme";
import { Mark } from "./Mark";

interface OptionRowProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** radio: one answer (circle). check: several (square) */
  kind?: "radio" | "check";
  /** A muted line under the label; the row grows to 76 and the label is always strong */
  detail?: string;
}

/** A choice on a hairline row, with its Mark on the right. Wrap a list of them in <OptionList>. */
export function OptionRow({ label, selected, onPress, kind = "radio", detail }: OptionRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={kind === "radio" ? "radio" : "checkbox"}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [styles.row, detail ? styles.tall : null, pressed && { backgroundColor: role.sand }]}
    >
      {detail ? (
        <View style={styles.words}>
          <Text style={[text.strong, { color: role.ink }]}>{label}</Text>
          <Text style={[text.small, { color: role.muted }]}>{detail}</Text>
        </View>
      ) : (
        <Text style={[selected ? text.strong : text.body, styles.label]}>{label}</Text>
      )}
      <Mark on={selected} kind={kind} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: layout.optionRowHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  label: { flex: 1, color: role.ink },
  tall: { minHeight: 76, paddingVertical: space[3] },
  words: { flex: 1, gap: 2 },
});
