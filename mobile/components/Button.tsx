import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";
import { layout, radii, role, space, text } from "../lib/theme";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "cream" | "dark";

interface ButtonProps {
  title: string;
  onPress: () => void;
  /** primary: the main action. secondary: an alternative. quiet: Cancel and Skip. cream and dark: on green or night only. */
  variant?: Variant;
  /** 44 tall, for use inside a list or card */
  compact?: boolean;
  /** 36 tall with a 44 tap area, only for Add more on a checked list row */
  small?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Read after the title by screen readers, e.g. why a button is disabled */
  accessibilityHint?: string;
}

/** edge: the darker lip along the bottom that the button presses down into */
const look: Record<Variant, { bg: string; pressed: string; fg: string; border: string; edge: string | null }> = {
  primary: { bg: role.green, pressed: role.greenPressed, fg: role.page, border: role.green, edge: role.greenPressed },
  secondary: { bg: role.paper, pressed: role.sand, fg: role.ink, border: role.outline, edge: role.track },
  quiet: { bg: "transparent", pressed: role.sand, fg: role.ink, border: role.outline, edge: null },
  danger: { bg: "transparent", pressed: role.sand, fg: role.clay, border: role.clay, edge: null },
  cream: { bg: role.page, pressed: role.sand, fg: role.night, border: role.page, edge: role.faint },
  dark: { bg: "transparent", pressed: role.green, fg: role.page, border: "rgba(245, 234, 216, 0.55)", edge: null },
};

export function Button({ title, onPress, variant = "primary", compact, small, disabled = false, icon, style, accessibilityHint }: ButtonProps) {
  const v = look[variant];
  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      disabled={disabled}
      hitSlop={small ? 4 : undefined}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: small ? 36 : compact ? layout.minTapTarget : layout.ctaHeight,
          paddingHorizontal: small ? 12 : compact ? 14 : 20,
          // minHeight plus padding, so large text never clips. 2 more below a lip, so the label sits centered above it
          paddingTop: small ? 4 : 8,
          paddingBottom: (small ? 4 : 8) + (v.edge ? 2 : 0),
          backgroundColor: pressed ? v.pressed : v.bg,
          borderColor: v.border,
          transform: [{ translateY: pressed ? 2 : 0 }],
        },
        disabled && styles.disabled,
        style,
      ]}
    >
      {({ pressed }) => (
        <>
          {/* The lip: 2 tall inside the border. It goes when pressed, as the button moves down 2 */}
          {v.edge && !pressed ? <View pointerEvents="none" style={[styles.lip, { backgroundColor: v.edge }]} /> : null}
          {icon}
          <Text style={[compact || small ? text.smallStrong : text.strong, { color: v.fg }]}>{title}</Text>
        </>
      )}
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
    overflow: "hidden",
  },
  lip: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2 },
  disabled: { opacity: 0.45 },
});
