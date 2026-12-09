import { Pressable, StyleSheet, Text, View } from "react-native";
import { radii, role, space, text } from "../lib/theme";

interface TilesProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>;
  selected: T | null;
  onSelect: (value: T) => void;
}

/** One answer from two to four short labels: a 2-column grid of 60-tall tiles. */
export function Tiles<T extends string>({ options, selected, onSelect }: TilesProps<T>) {
  return (
    <View style={styles.grid} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.value === selected;
        return (
          <Pressable
            key={o.value}
            onPress={() => onSelect(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            style={({ pressed }) => [
              styles.tile,
              on ? styles.on : pressed && { backgroundColor: role.sand },
              pressed && { transform: [{ translateY: 2 }] },
            ]}
          >
            <Text style={[text.label, { color: on ? role.page : role.ink }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  tile: {
    flexBasis: "48%",
    flexGrow: 1,
    height: 60,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  on: { backgroundColor: role.green, borderColor: role.green },
});
