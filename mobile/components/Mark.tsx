import { StyleSheet, View } from "react-native";
import { Check } from "lucide-react-native";
import { radii, role } from "../lib/theme";

/** The only checkbox and radio. Circle: one answer. Square: several. The row around it takes the tap. */
export function Mark({ on, kind = "check" }: { on: boolean; kind?: "check" | "radio" }) {
  return (
    <View style={[styles.mark, { borderRadius: kind === "radio" ? 11 : radii.check }, on && styles.on]}>
      {on && (kind === "check" ? <Check size={14} strokeWidth={2.4} color={role.page} /> : <View style={styles.dot} />)}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { width: 22, height: 22, borderWidth: 1.5, borderColor: role.muted, alignItems: "center", justifyContent: "center" },
  on: { backgroundColor: role.green, borderColor: role.green },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: role.page },
});
