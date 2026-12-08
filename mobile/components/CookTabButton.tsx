import { Image, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { colors, fonts } from "../lib/theme";
import creamLogo from "../assets/logo-cream.png";

/** The parts of the tab bar's button props this button uses */
interface CookTabButtonProps {
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: ((e: GestureResponderEvent) => void) | null;
  "aria-selected"?: boolean;
}

/**
 * The raised green "Cook" button in the middle of the tab bar, with the Grovr logo in cream.
 * It sits above the bar so it reads as the app's main action; a darker ring
 * shows when the Cook tab is open.
 */
export function CookTabButton(props: CookTabButtonProps) {
  const selected = props["aria-selected"] === true;

  return (
    <Pressable
      onPress={(e) => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
          <View style={[styles.circle, selected && styles.circleSelected, pressed && styles.circlePressed]}>
            <Image source={creamLogo} style={styles.logo} resizeMode="contain" accessibilityIgnoresInvertColors />
          </View>
          <Text style={[styles.label, selected && styles.labelSelected]}>Cook</Text>
        </>
      )}
    </Pressable>
  );
}

const SIZE = 58;

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    alignItems: "center",
  },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    marginTop: -26, // lifts the button above the bar
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderColor: colors.surface, // matches the bar, so the circle looks cut out of it
    shadowColor: colors.cta[900],
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 6,
  },
  logo: {
    width: 40,
    height: 40,
  },
  circleSelected: {
    borderColor: colors.cta[200],
  },
  circlePressed: {
    backgroundColor: colors.cta.pressed,
  },
  label: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    lineHeight: 13,
    marginTop: 2.5, // lines up with the other tab labels
    color: colors.neutral[600],
  },
  labelSelected: {
    color: colors.cta[800],
  },
});
