import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { layout, role, text } from "../lib/theme";

/** Underlined green link. Only for See all, Forgot password, Sign in and Mark as cooked. */
export function TextLink({ title, onPress, style }: { title: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={[styles.wrap, style]}>
      {({ pressed }) => (
        <Text style={[text.smallStrong, styles.label, pressed && { color: role.greenPressed }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: layout.minTapTarget, justifyContent: "center" },
  label: { color: role.green, textDecorationLine: "underline" },
});
