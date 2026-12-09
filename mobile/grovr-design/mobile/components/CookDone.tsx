import { useEffect, useRef } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { layout, role, space, text } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

/**
 * End of Cook mode. The logo starts in the middle and its shelves fill, it slides left,
 * a green check pops in on the right and draws itself, then onFinished goes Home.
 */

const LOGO = 112;
const CHECK = 100;
const GAP = space[6];
const SLIDE_AT = 1300;
const POP_AT = 1800;
const TICK_AT = 2100;
const LEAVE_AT = 4200;
const TICK_LENGTH = 66;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function CookDone({ message, onFinished }: { message: string; onFinished: () => void }) {
  const reduced = useReducedMotion();
  const slide = useSharedValue(reduced ? 1 : 0);
  const pop = useSharedValue(reduced ? 1 : 0);
  const tick = useSharedValue(reduced ? 1 : 0);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(message);
    if (!reduced) {
      slide.value = withDelay(SLIDE_AT, withTiming(1, { duration: 500, easing: Easing.bezier(0.3, 0.7, 0.2, 1) }));
      pop.value = withDelay(POP_AT, withSequence(withTiming(1.14, { duration: 250 }), withTiming(1, { duration: 200 })));
      tick.value = withDelay(TICK_AT, withTiming(1, { duration: 350, easing: Easing.out(Easing.quad) }));
    }
    const t = setTimeout(() => finished.current(), LEAVE_AT);
    return () => clearTimeout(t);
    // Plays once, when the screen appears
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start: logo centered. End: logo and check centered as a pair.
  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(slide.value, [0, 1], [(CHECK + GAP) / 2, 0]) }],
  }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, pop.value), transform: [{ scale: pop.value }] }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: TICK_LENGTH * (1 - tick.value) }));

  return (
    <View style={styles.screen}>
      <View style={styles.row}>
        <Animated.View style={logoStyle}>
          <GrovrLogo size={LOGO} animate="once" />
        </Animated.View>
        <Animated.View style={checkStyle}>
          <Svg width={CHECK} height={CHECK} viewBox="0 0 100 100">
            <Circle cx={50} cy={50} r={50} fill={role.green} />
            <AnimatedPath
              d="M28 52 L44 68 L73 36"
              fill="none"
              stroke={role.page}
              strokeWidth={8}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={[TICK_LENGTH, TICK_LENGTH]}
              animatedProps={tickProps}
            />
          </Svg>
        </Animated.View>
      </View>
      <Text style={[text.display, styles.message]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    paddingTop: 176, // the same place the logo sits on every screen
    gap: 20,
    paddingHorizontal: layout.screenGutter,
    backgroundColor: role.page,
  },
  row: { flexDirection: "row", alignItems: "center", gap: GAP },
  message: { color: role.ink, textAlign: "center" },
});
