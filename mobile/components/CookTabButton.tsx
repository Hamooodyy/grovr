import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { fonts, role, text } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

/** The parts of the tab bar's button props this button uses */
interface CookTabButtonProps {
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: ((e: GestureResponderEvent) => void) | null;
  "aria-selected"?: boolean;
}

/** The raised green Cook circle in the middle of the tab bar, with the cream mark. */
export function CookTabButton(props: CookTabButtonProps) {
  const selected = props["aria-selected"] === true;
  return (
    <Pressable
      onPress={(e) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        props.onPress?.(e);
      }}
      onLongPress={props.onLongPress ?? undefined}
      accessibilityRole="tab"
      accessibilityLabel="Cook"
      accessibilityState={{ selected }}
      style={styles.wrapper}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.circle, pressed && styles.pressed]}>
            {!pressed && <View style={styles.lip} />}
            <GrovrLogo size={32} color={role.page} />
          </View>
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[text.caption, { color: selected ? role.green : role.muted }, selected && { fontFamily: fonts.semibold }]}>
            Cook
          </Text>
        </>
      )}
    </Pressable>
  );
}

const SIZE = 56;

const styles = StyleSheet.create({
  // Same 50-tall box as the other tabs, label at the bottom; the circle rises out of it
  wrapper: { flex: 1, height: 55, alignItems: "center", justifyContent: "flex-end", gap: 4, transform: [{ translateY: 3 }] },
  circle: {
    width: SIZE,
    height: SIZE,
    marginTop: -32,
    borderRadius: SIZE / 2,
    backgroundColor: role.green,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  lip: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: role.greenPressed },
  pressed: { backgroundColor: role.greenPressed, transform: [{ translateY: 2 }] },
});
