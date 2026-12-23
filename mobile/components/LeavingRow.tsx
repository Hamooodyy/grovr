import { useEffect, type ReactNode } from "react";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { motion } from "../lib/theme";

/** Gap between rows leaving one after another */
const STAGGER = 40;
/** Rows after this many leave together, so a long list doesn't take ages */
const MAX_STAGGERED = 8;

/** How long until the last of `count` leaving rows has gone; remove them from the list after this. */
export function leaveDuration(count: number): number {
  return motion.exit + STAGGER * (Math.min(count, MAX_STAGGERED) - 1);
}

interface LeavingRowProps {
  /** True once the row is on its way out */
  leaving: boolean;
  /** Its place among the rows leaving together, for the stagger */
  order: number;
  children: ReactNode;
}

/**
 * A list row that fades and slides left (toward the My kitchen tab) when it leaves,
 * e.g. bought items moving from My list to the kitchen. Still when Reduce Motion is on.
 */
export function LeavingRow({ leaving, order, children }: LeavingRowProps) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (leaving && !reduced) {
      const delay = Math.min(Math.max(order, 0), MAX_STAGGERED - 1) * STAGGER;
      progress.value = withDelay(delay, withTiming(1, { duration: motion.exit, easing: Easing.in(Easing.cubic) }));
    } else {
      progress.value = 0;
    }
  }, [leaving, order, reduced, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.value,
    transform: [{ translateX: -32 * progress.value }],
  }));

  return <Animated.View style={style}>{children}</Animated.View>;
}
