import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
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

const STATUS_LINES = ["Checking your kitchen...", "Picking recipes...", "Almost there..."];
const FIRST_STATUS_MS = 1500;
const NEXT_STATUS_MS = 2200;

function Dot({ delay }: { delay: number }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) })
        ),
        -1
      )
    );
  }, [delay, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + progress.value * 0.65,
    transform: [{ translateY: -3 * progress.value }],
  }));

  return <Animated.View style={[styles.dot, style]} />;
}

export function TypingIndicator() {
  const [line, setLine] = useState(-1); // -1 = dots only

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    STATUS_LINES.forEach((_, i) => {
      timers.push(setTimeout(() => setLine(i), FIRST_STATUS_MS + i * NEXT_STATUS_MS));
    });
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.dots}>
        <Dot delay={0} />
        <Dot delay={150} />
        <Dot delay={300} />
      </View>
      {line >= 0 && (
        <Animated.Text key={line} entering={FadeIn.duration(250)} style={styles.status}>
          {STATUS_LINES[line]}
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
