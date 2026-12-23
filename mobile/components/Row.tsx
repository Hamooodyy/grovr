import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { layout, role, space, text } from "../lib/theme";

interface RowProps {
  label: string;
  detail?: string;
  /** Color for the detail line, e.g. clay for a warning; muted by default */
  detailColor?: string;
  /** Left of the label: a Mark or an icon */
  lead?: ReactNode;
  /** Right edge: a status word, quantity, Mark or chevron */
  trail?: ReactNode;
  /** Checked off: muted and struck through */
  done?: boolean;
  onPress?: () => void;
  accessibilityRole?: "button" | "checkbox" | "radio";
  checked?: boolean;
}

/** Every list row. Hairline below, nothing around it. */
export function Row({ label, detail, detailColor, lead, trail, done, onPress, accessibilityRole = "button", checked }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? accessibilityRole : undefined}
      accessibilityState={checked === undefined ? undefined : { checked }}
      style={({ pressed }) => [
        styles.row,
        { minHeight: detail ? layout.rowHeightTwoLine : layout.rowHeight },
        pressed && { backgroundColor: role.sand },
      ]}
    >
      {lead}
      <View style={{ flex: 1 }}>
        <Text style={[text.label, { color: done ? role.muted : role.ink }, done && styles.done]}>{label}</Text>
        {detail ? <Text style={[text.small, { color: detailColor ?? role.muted }]}>{detail}</Text> : null}
      </View>
      {trail}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: role.line,
    backgroundColor: role.page, // opaque, so swipe actions stay hidden behind it
  },
  done: { textDecorationLine: "line-through" },
});
