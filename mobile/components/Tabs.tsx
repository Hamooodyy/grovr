import { Pressable, StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";

interface TabsProps<T extends string> {
  items: ReadonlyArray<{ key: T; label: string }>;
  selected: T;
  onSelect: (key: T) => void;
}

/** The only tab control inside a screen. For a second level, use Chips under it. */
export function Tabs<T extends string>({ items, selected, onSelect }: TabsProps<T>) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {items.map(({ key, label }) => {
        const on = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={[styles.tab, on && styles.tabOn]}
          >
            <Text style={[on ? text.strong : text.label, { color: on ? role.ink : role.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: space[6], borderBottomWidth: 1, borderBottomColor: role.line },
  tab: { height: 48, justifyContent: "center", marginBottom: -1, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabOn: { borderBottomColor: role.ink },
});
