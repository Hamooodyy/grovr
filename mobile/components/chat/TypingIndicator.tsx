import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { colors, fonts } from "../../lib/theme";

/**
 * Shown while Grovr is writing a reply: three softly pulsing dots, then after a
 * beat a status line that walks through what it's doing, so the wait feels like work.
 */

const DEFAULT_STATUS_LINES = ["Checking your kitchen...", "Picking recipes...", "Almost there..."];
const FIRST_STATUS_MS = 1500;
const NEXT_STATUS_MS = 2200;

function Dot({ delay }: { delay: number }) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    // Reduce Motion: the dots hold still, half lit
    if (reduced) {
      progress.value = 0.5;
      return;
    }
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 500, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 500, easing: Easing.inOut(Easing.quad) })
        ),
        -1
      )
    );
  }, [delay, progress, reduced]);

  // A soft pulse only; no hopping
  const style = useAnimatedStyle(() => ({
    opacity: 0.3 + progress.value * 0.7,
  }));

  return <Animated.View style={[styles.dot, style]} />;
}

/** `lines` replaces the default status lines (e.g. Cook mode doesn't pick recipes). */
export function TypingIndicator({ lines = DEFAULT_STATUS_LINES }: { lines?: string[] }) {
  const reduced = useReducedMotion();
  const [line, setLine] = useState(-1); // -1 = dots only

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    lines.forEach((_, i) => {
      timers.push(setTimeout(() => setLine(i), FIRST_STATUS_MS + i * NEXT_STATUS_MS));
    });
    return () => timers.forEach(clearTimeout);
  }, [lines]);

  return (
    <View style={styles.container}>
      <View style={styles.dots}>
        <Dot delay={0} />
        <Dot delay={150} />
        <Dot delay={300} />
      </View>
      {line >= 0 && (
        <Animated.Text key={line} entering={reduced ? undefined : FadeIn.duration(250)} style={styles.status}>
          {lines[line]}
        </Animated.Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 24,
  },
  dots: {
    flexDirection: "row",
    gap: 5,
    paddingVertical: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.accent2.DEFAULT,
  },
  status: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.neutral[600],
  },
});
