import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { Check } from "lucide-react-native";
import { motion, radii, role, space, text } from "../lib/theme";

interface CheckRowProps {
  label: string;
  /** Right side, e.g. "0.5 gallon" */
  amount?: string;
  checked: boolean;
  onToggle: () => void;
  /** A muted second line under the name, e.g. "Added by Sam"; struck through with the name when checked */
  detail?: string;
  /** After the amount, only while checked (Add more) */
  trail?: React.ReactNode;
}

/**
 * A My list row: square checkbox, name, amount. Checking it fills the box (120 ms), then a line
 * draws through the name (250 ms). Unchecking undoes it at once.
 */
export function CheckRow({ label, amount, checked, onToggle, trail, detail }: CheckRowProps) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(checked ? 1 : 0);
  const strike = useSharedValue(checked ? 1 : 0);
  const textWidth = useSharedValue(0);
  const first = useRef(true);

  useEffect(() => {
    // Draw the first render as it is; animate only real changes
    if (first.current) {
      first.current = false;
      return;
    }
    if (!checked || reduced) {
      fill.value = checked ? 1 : 0;
      strike.value = checked ? 1 : 0;
      return;
    }
    fill.value = withTiming(1, { duration: motion.check });
    strike.value = withDelay(motion.check, withTiming(1, { duration: motion.strike }));
  }, [checked, fill, strike, reduced]);

  const boxFill = useAnimatedStyle(() => ({ opacity: fill.value, transform: [{ scale: 0.6 + 0.4 * fill.value }] }));
  const line = useAnimatedStyle(() => ({ width: textWidth.value * strike.value }));

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityLabel={[label, amount, detail].filter(Boolean).join(", ")}
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: role.sand }]}
    >
      <View style={styles.box}>
        <Animated.View style={[styles.boxOn, boxFill]}>
          <Check size={14} strokeWidth={2.4} color={role.page} />
        </Animated.View>
      </View>
      <View style={styles.labelWrap}>
        <View
          style={styles.labelInner}
          onLayout={(e: LayoutChangeEvent) => {
            textWidth.value = e.nativeEvent.layout.width;
          }}
        >
          <Text style={[text.label, { color: checked ? role.muted : role.ink }]} numberOfLines={1}>
            {label}
          </Text>
          <Animated.View style={[styles.strike, line]} />
        </View>
        {detail ? (
          <Text
            style={[text.small, { color: role.muted }, checked && styles.struck]}
            numberOfLines={1}
          >
            {detail}
          </Text>
        ) : null}
      </View>
      {amount ? (
        <Text style={[text.small, styles.amount]} numberOfLines={1}>
          {amount}
        </Text>
      ) : null}
      {checked ? trail : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 60,
    // Room above and below when a row grows (an "Added by" line at large text); no change at normal size
    paddingVertical: space[2],
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
    backgroundColor: role.page, // opaque, so swipe actions stay hidden behind it
  },
  box: { width: 22, height: 22, borderRadius: radii.check, borderWidth: 1.5, borderColor: role.muted },
  boxOn: {
    position: "absolute",
    top: -1.5,
    left: -1.5,
    width: 22,
    height: 22,
    borderRadius: radii.check,
    backgroundColor: role.green,
    alignItems: "center",
    justifyContent: "center",
  },
  labelWrap: { flex: 1, alignItems: "flex-start" },
  labelInner: { maxWidth: "100%", justifyContent: "center" },
  strike: { position: "absolute", left: 0, height: 1.5, top: 11, backgroundColor: role.muted },
  struck: { textDecorationLine: "line-through" },
  amount: { color: role.muted, fontVariant: ["tabular-nums"] },
});
