import { Pressable, StyleSheet } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { icons, layout, radii, role } from "../lib/theme";

/** 44 sand circle with a chevron. The only back control. */
export function BackButton({ onPress, label = "Back" }: { onPress: () => void; label?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.button, pressed && { transform: [{ translateY: 2 }] }]}
    >
      <ChevronLeft size={icons.size} strokeWidth={icons.stroke} color={role.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    borderRadius: radii.round,
    backgroundColor: role.sand,
    alignItems: "center",
    justifyContent: "center",
  },
});
