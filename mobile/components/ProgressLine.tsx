import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { role } from "../lib/theme";

/**
 * Progress when the length of the wait is unknown: one 3-tall line that creeps toward 92%,
 * then fills when done is true. Always pair it with a sentence saying what's happening.
 */
export function ProgressLine({ done = false, creepMs = 8000 }: { done?: boolean; creepMs?: number }) {
  const reduced = useReducedMotion();
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = done
      ? withTiming(1, { duration: reduced ? 0 : 300 })
      : withTiming(0.92, { duration: reduced ? 0 : creepMs, easing: Easing.out(Easing.quad) });
  }, [done, creepMs, fill, reduced]);

  const style = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  return (
    <View style={styles.track} accessibilityRole="progressbar">
      <Animated.View style={[styles.fill, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { alignSelf: "stretch", height: 3, borderRadius: 1.5, backgroundColor: role.track, overflow: "hidden" },
  fill: { height: 3, borderRadius: 1.5, backgroundColor: role.green },
});
