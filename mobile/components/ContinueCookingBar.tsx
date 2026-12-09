import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { X } from "lucide-react-native";
import { endCook, useCookSession } from "../lib/cook-session";
import { formatClock } from "../lib/cook-utils";
import { layout, radii, role, shadows, space, text } from "../lib/theme";
import { useNow } from "./cook/TimerStrip";
import { DOT } from "./RecipeCard";

/**
 * Slim bar above the tab bar while a recipe is mid-cook, like a "now playing" bar.
 * Shows where they are and the nearest timer; tapping returns to Cook mode.
 */
/** Extra space a scrolling tab screen needs at its bottom so the cooking bar never covers its last row. */
export function useCookingBarSpace(): number {
  return useCookSession() ? 64 + 28 : 0;
}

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
      <View style={styles.bar}>
        <Pressable
          onPress={() => router.push("/cook-mode")}
          style={styles.main}
          accessibilityRole="button"
          accessibilityLabel={`Continue cooking ${session.original.title}`}
        >
          <Text style={[text.strong, { color: role.page }]} numberOfLines={1}>
            {session.original.title}
          </Text>
          <Text style={[finished ? text.smallStrong : text.small, { color: finished ? role.page : role.mist }]} numberOfLines={1}>
            {finished ? "Time's up" : next ? `${where}${DOT}${formatClock((next.endsAt - now) / 1000).padStart(5, "0")} left` : where}
          </Text>
        </Pressable>
        <Pressable onPress={stop} style={styles.close} accessibilityRole="button" accessibilityLabel="Stop cooking">
          <X size={22} strokeWidth={1.6} color={role.page} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: "absolute", left: 16, right: 16, bottom: layout.tabBarHeight + 28 },
  bar: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingLeft: space[4],
    paddingRight: space[1],
    borderRadius: radii.card,
    backgroundColor: role.night,
    ...shadows.float,
  },
  main: { flex: 1, minWidth: 0, paddingVertical: space[2] },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
