import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { Timer, X } from "lucide-react-native";
import { removeTimer, type CookTimer } from "../../lib/cook-session";
import { formatClock } from "../../lib/cook-utils";
import { motion, radii, role, space, text } from "../../lib/theme";

/** Re-renders every second while `active`, for live countdowns. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** Running timers on green at the top of a step. A finished one turns clay, says "Time's up" and pulses until dismissed. */
export function TimerStrip({ timers }: { timers: CookTimer[] }) {
  const now = useNow(timers.some((t) => !t.done));
  if (timers.length === 0) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {timers.map((t) => (
        <TimerChip key={t.id} timer={t} remaining={Math.ceil((t.endsAt - now) / 1000)} />
      ))}
    </ScrollView>
  );
}

function TimerChip({ timer, remaining }: { timer: CookTimer; remaining: number }) {
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value =
      timer.done && !reduced ? withRepeat(withTiming(0.72, { duration: motion.pulse / 2 }), -1, true) : 1;
  }, [timer.done, reduced, opacity]);
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[styles.chip, timer.done && styles.done, pulse]}
      accessible
      accessibilityLabel={timer.done ? `${timer.label} timer: time's up` : `${timer.label} timer: ${formatClock(remaining)} left`}
    >
      <Timer size={20} strokeWidth={1.6} color={role.page} />
      <Text style={[text.heading, styles.time]}>
        {timer.done ? "Time's up" : formatClock(remaining).padStart(5, "0")}
      </Text>
      <Text style={[text.small, { color: timer.done ? role.page : role.mist }]}>{timer.label}</Text>
      <Pressable onPress={() => removeTimer(timer.id)} style={styles.close} accessibilityRole="button" accessibilityLabel="Dismiss timer">
        <X size={18} strokeWidth={1.6} color={role.page} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  strip: { gap: space[2] },
  chip: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 14,
    paddingRight: space[1],
    borderRadius: radii.control,
    backgroundColor: role.green,
  },
  done: { backgroundColor: role.clay },
  time: { color: role.page, lineHeight: 24, fontVariant: ["tabular-nums"] },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
