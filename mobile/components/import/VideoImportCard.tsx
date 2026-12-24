import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "@clerk/expo";
import { useFocusEffect, useRouter } from "expo-router";
import { getVideoImport, removeVideoImport, type VideoImport } from "../../lib/api";
import { radii, role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { GrovrLogo } from "../GrovrLogo";
import { ProgressLine } from "../ProgressLine";

const POLL_MS = 4000;

const FAILED: Record<"not_recipe" | "too_long" | "failed", string> = {
  not_recipe: "We couldn't find a recipe in that video. This didn't use up an import.",
  too_long: "That video is over 3 minutes. This didn't use up an import.",
  failed: "Something went wrong reading it. This didn't use up an import.",
};

/**
 * The sand card at the top of the Cookbook while a video import is read in the background,
 * then "ready to check". It's the household's: everyone in it sees the same card.
 * grovr-import design: CookbookImporting, CookbookImportReady.
 */
export function VideoImportCard({ preview }: { preview?: VideoImport | null }) {
  const router = useRouter();
  const { getToken } = useAuth();
  const [job, setJob] = useState<VideoImport | null>(preview ?? null);
  const [focused, setFocused] = useState(false);
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const load = useCallback(async () => {
    if (preview !== undefined) return;
    try {
      const token = await getTokenRef.current();
      if (token) setJob(await getVideoImport(token));
    } catch {
      /* the card just doesn't change */
    }
  }, [preview]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      load();
      return () => setFocused(false);
    }, [load])
  );

  // While it's being read and the Cookbook is on screen, check back for the result
  const reading = job?.status === "reading";
  useEffect(() => {
    if (!reading || !focused) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [reading, focused, load]);

  if (!job) return null;

  async function dismiss() {
    if (!job) return;
    setJob(null);
    try {
      const token = await getTokenRef.current();
      if (token) await removeVideoImport(token, job.id);
    } catch {
      /* it shows again next time; harmless */
    }
  }

  const title =
    job.status === "reading" ? "Watching your video..." : job.status === "ready" ? "Your recipe is ready to check" : "Couldn't read your video";

  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <View style={styles.top}>
        <GrovrLogo size={28} />
        <View style={styles.words}>
          <Text style={[text.strong, { color: role.ink }]}>{title}</Text>
          {job.status === "ready" ? (
            <Text style={[text.small, { color: role.muted }]} numberOfLines={1}>
              {job.recipe.title}
            </Text>
          ) : job.status === "failed" ? (
            <Text style={[text.small, { color: role.muted }]}>{FAILED[job.error]}</Text>
          ) : null}
        </View>
      </View>
      {job.status === "reading" ? (
        <ProgressLine creepMs={50000} />
      ) : job.status === "ready" ? (
        <Button title="Check it" compact onPress={() => router.push(`/import?importId=${job.id}`)} />
      ) : (
        <Button title="OK" variant="quiet" compact onPress={dismiss} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 24,
    marginTop: space[4],
    padding: 20,
    gap: space[4],
    borderRadius: radii.card,
    backgroundColor: role.sand,
  },
  top: { flexDirection: "row", alignItems: "center", gap: space[4] },
  words: { flex: 1, gap: 2 },
});
