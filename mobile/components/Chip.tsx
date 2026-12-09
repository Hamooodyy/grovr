import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { X } from "lucide-react-native";
import { layout, radii, role, text } from "../lib/theme";

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Sand with an X: tapping removes it */
  removable?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Several answers from a longer set, or a filter. 44 tall. */
export function Chip({ label, selected = false, onPress, removable = false, style }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={removable ? "button" : "checkbox"}
      accessibilityState={removable ? undefined : { checked: selected }}
      accessibilityLabel={removable ? `Remove ${label}` : label}
      style={({ pressed }) => [
        styles.chip,
        removable ? styles.removable : selected && styles.selected,
        pressed && { transform: [{ translateY: 2 }] },
        style,
      ]}
    >
      <Text style={[text.smallMedium, { color: selected && !removable ? role.page : role.ink }]} numberOfLines={1}>
        {label}
      </Text>
      {removable ? <X size={18} strokeWidth={1.6} color={role.ink} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: layout.minTapTarget,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
  },
  selected: { backgroundColor: role.green, borderColor: role.green },
  removable: { backgroundColor: role.sand },
});
