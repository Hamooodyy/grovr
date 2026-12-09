import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { layout, radii, role, space, text } from "../lib/theme";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "cream" | "dark" | "ghost";

interface ButtonProps {
  title: string;
  onPress: () => void;
  /** primary: the main action. secondary: an alternative. quiet: Cancel and Skip. cream and dark: on green or night only. */
  variant?: Variant;
  /** 44 tall, for use inside a list or card */
  compact?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** edge: the darker lip along the bottom that the button presses down into */
const look: Record<Variant, { bg: string; pressed: string; fg: string; border: string; edge: string | null }> = {
  primary: { bg: role.green, pressed: role.greenPressed, fg: role.page, border: role.green, edge: role.greenPressed },
  secondary: { bg: role.paper, pressed: role.sand, fg: role.ink, border: role.outline, edge: role.outline },
  quiet: { bg: "transparent", pressed: role.sand, fg: role.ink, border: role.outline, edge: null },
  danger: { bg: "transparent", pressed: role.sand, fg: role.clay, border: role.clay, edge: null },
  cream: { bg: role.page, pressed: role.sand, fg: role.night, border: role.page, edge: role.faint },
  dark: { bg: "transparent", pressed: role.green, fg: role.page, border: "rgba(245, 234, 216, 0.55)", edge: null },
  ghost: { bg: "transparent", pressed: role.sand, fg: role.ink, border: role.outline, edge: null }, // old name for quiet
};

export function Button({ title, onPress, variant = "primary", compact, disabled = false, icon, style }: ButtonProps) {
  const v = look[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: compact ? layout.minTapTarget : layout.ctaHeight,
          paddingHorizontal: compact ? 14 : 20,
          paddingVertical: 8, // minHeight plus padding, so large text settings never clip
          backgroundColor: pressed ? v.pressed : v.bg,
          borderColor: v.border,
          borderBottomColor: v.edge ?? v.border,
          // The lip is 3 at rest and 1 when pressed; moving down 2 makes it look pushed in
          borderBottomWidth: v.edge && !pressed ? 3 : 1,
          transform: [{ translateY: pressed ? 2 : 0 }],
        },
        disabled && styles.disabled,
        style,
      ]}
    >
      {icon}
      <Text style={[compact ? text.smallStrong : text.strong, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[2],
    borderRadius: radii.control,
    borderWidth: 1,
  },
  disabled: { opacity: 0.45 },
});
