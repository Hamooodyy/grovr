import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { layout, role, text } from "../lib/theme";

const TONES = { green: role.green, ink: role.ink, clay: role.clay } as const;

/**
 * Underlined link. Green: See all, Forgot password, Sign in, Mark as cooked.
 * Ink: Cancel on a pending household invite. Clay: Leave household (a link, so it never looks like the main action).
 */
export function TextLink({
  title,
  onPress,
  style,
  tone = "green",
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: keyof typeof TONES;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel} hitSlop={8} style={[styles.wrap, style]}>
      {({ pressed }) => (
        <Text
          style={[
            text.smallStrong,
            styles.label,
            { color: TONES[tone] },
            pressed && { color: tone === "green" ? role.greenPressed : role.muted },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { minHeight: layout.minTapTarget, justifyContent: "center" },
  label: { textDecorationLine: "underline" },
});
