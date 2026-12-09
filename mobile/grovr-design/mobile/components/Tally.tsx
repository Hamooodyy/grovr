import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { motion, role } from "../lib/theme";

/** One stroke per ingredient, filled for the ones you have. Always show the count in words beside it. */
export function Tally({ have, total, onGreen = false }: { have: number; total: number; onGreen?: boolean }) {
  const on = onGreen ? role.page : role.green;
  const off = onGreen ? role.nightTrack : role.faint;
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: total }, (_, i) => (
        <Stroke key={i} index={i} height={onGreen ? 20 : 16} color={i < have ? on : off} />
      ))}
    </View>
  );
}

/** Grows up from the baseline, one after another, when the card appears. */
function Stroke({ index, height, color }: { index: number; height: number; color: string }) {
  const reduced = useReducedMotion();
  const grow = useSharedValue(reduced ? 1 : 0.2);
  useEffect(() => {
    grow.value = reduced
      ? 1
      : withDelay(index * motion.tallyStroke, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [grow, index, reduced]);
  const style = useAnimatedStyle(() => ({ height: height * grow.value, opacity: grow.value }));
  return (
    <View style={{ height, justifyContent: "flex-end" }}>
      <Animated.View style={[styles.stroke, { backgroundColor: color }, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 3 },
  stroke: { width: 4, borderRadius: 1.5 },
});
