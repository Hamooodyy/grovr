import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { ChefHat, X } from "lucide-react-native";
import { endCook, useCookSession } from "../lib/cook-session";
import { formatClock } from "../lib/cook-utils";
import { colors, fonts, layout, radii, shadows } from "../lib/theme";
import { useNow } from "./cook/TimerStrip";

/**
 * Slim bar above the tab bar while a recipe is mid-cook, like a "now playing" bar.
 * Shows where they are and the nearest timer; tapping returns to Cook mode.
 */
export function ContinueCookingBar() {
  const router = useRouter();
  const session = useCookSession();
  const running = session?.timers.filter((t) => !t.done) ?? [];
  const now = useNow(running.length > 0);
  if (!session) return null;

  const finished = session.timers.some((t) => t.done);
  const next = running.sort((a, b) => a.endsAt - b.endsAt)[0];
  const where =
    session.phase === "prep"
      ? "Getting ready"
      : session.phase === "finish"
      ? "Ready to rate"
      : `Step ${session.step + 1} of ${session.original.instructions.length}`;

  function stop() {
    Alert.alert("Stop cooking?", "Your progress and timers will be cleared.", [
      { text: "Keep cooking", style: "cancel" },
      { text: "Stop", style: "destructive", onPress: endCook },
    ]);
  }

  return (
    <View pointerEvents="box-none" style={styles.wrapper}>
      <Pressable
        onPress={() => router.push("/cook-mode")}
        style={({ pressed }) => [styles.bar, pressed && { opacity: 0.9 }]}
        accessibilityLabel={`Continue cooking ${session.original.title}`}
      >
        <View style={styles.icon}>
          <ChefHat size={18} color={colors.bg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>
            Continue cooking: {session.original.title}
          </Text>
          <Text style={[styles.sub, finished && styles.subAlert]} numberOfLines={1}>
            {finished ? "Time's up!" : next ? `${where} · ⏱ ${formatClock((next.endsAt - now) / 1000)}` : where}
          </Text>
        </View>
        <Pressable onPress={stop} hitSlop={10} accessibilityLabel="Stop cooking">
          <X size={18} color={colors.neutral[600]} />
        </Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: layout.screenGutter,
    right: layout.screenGutter,
    bottom: layout.tabBarHeight + 10,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    backgroundColor: colors.bg,
    ...shadows.md,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.body, fontSize: 12, color: colors.neutral[600], marginTop: 1 },
  subAlert: { color: colors.accent[700], fontFamily: fonts.bodySemiBold },
});
