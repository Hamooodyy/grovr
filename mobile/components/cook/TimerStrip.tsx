import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Timer, X } from "lucide-react-native";
import { removeTimer, type CookTimer } from "../../lib/cook-session";
import { formatClock } from "../../lib/cook-utils";
import { colors, fonts, radii } from "../../lib/theme";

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

/** Running timers in a strip at the top of Cook mode. Finished ones say "Time's up" until dismissed. */
export function TimerStrip({ timers }: { timers: CookTimer[] }) {
  const now = useNow(timers.some((t) => !t.done));
  if (timers.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {timers.map((t) => {
        const remaining = Math.ceil((t.endsAt - now) / 1000);
        return (
          <View key={t.id} style={[styles.pill, t.done && styles.pillDone]}>
            <Timer size={15} color={t.done ? colors.bg : colors.cta.DEFAULT} />
            <View>
              <Text style={[styles.time, t.done && styles.textDone]}>
                {t.done ? "Time's up" : formatClock(remaining)}
              </Text>
              <Text style={[styles.label, t.done && styles.textDone]}>{t.label}</Text>
            </View>
            <Pressable onPress={() => removeTimer(t.id)} hitSlop={10} accessibilityLabel="Dismiss timer">
              <X size={15} color={t.done ? colors.bg : colors.neutral[600]} />
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: {
    gap: 8,
    paddingVertical: 4,
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.cta[100],
  },
  pillDone: {
    backgroundColor: colors.accent.DEFAULT,
    borderColor: colors.accent.DEFAULT,
  },
  time: {
    fontFamily: fonts.bodyBold,
    fontSize: 15,
    color: colors.cta.DEFAULT,
    fontVariant: ["tabular-nums"],
  },
  label: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.neutral[600],
  },
  textDone: {
    color: colors.bg,
  },
});
