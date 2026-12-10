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
            <GrovrLogo size={34} color={role.page} />
          </View>
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[text.caption, { color: selected ? role.green : role.muted }, selected && { fontFamily: fonts.semibold }]}>
            Cook
          </Text>
        </>
      )}
    </Pressable>
  );
}

const SIZE = 60;

const styles = StyleSheet.create({
  // Fills its slot in the pill; the label lines up with the other tabs' labels (12 from the bottom) and the circle rises out of the top
  wrapper: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 4, paddingBottom: 12 },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: role.green,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  lip: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: role.greenPressed },
  pressed: { backgroundColor: role.greenPressed, transform: [{ translateY: 2 }] },
});
