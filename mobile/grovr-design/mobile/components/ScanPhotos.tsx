import { useEffect, useRef } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Check } from "lucide-react-native";
import { radii, role, space, text } from "../lib/theme";

/**
 * Onboarding: "Spotting ingredients..." while the kitchen photos are read together.
 * A check pops onto each photo as its result arrives. The line creeps toward 92%,
 * fills when every photo is done, then onFinished runs.
 * Pass only the spots that have a photo: a skipped spot is left out.
 */

export interface ScanPhoto {
  key: string; // "fridge" | "pantry" | "spice"
  label: string; // read aloud, not drawn
  uri: string;
  done: boolean;
}

const WIDTH = 104;
const HEIGHT = 138;
const BADGE = 30;
const CREEP_MS = 20000; // a read usually takes 15 to 20 seconds
const LINGER_MS = 600; // long enough to see the last check

export function ScanPhotos({ photos, onFinished }: { photos: ScanPhoto[]; onFinished: () => void }) {
  const reduced = useReducedMotion();
  const line = useSharedValue(0);
  const finished = useRef(onFinished);
  finished.current = onFinished;
  const allDone = photos.length > 0 && photos.every((p) => p.done);

  useEffect(() => {
    if (!allDone) {
      line.value = withTiming(0.92, { duration: CREEP_MS, easing: Easing.out(Easing.quad) });
      return;
    }
    line.value = withTiming(1, { duration: reduced ? 0 : 300 });
    const t = setTimeout(() => finished.current(), LINGER_MS);
    return () => clearTimeout(t);
  }, [allDone, line, reduced]);

  const lineStyle = useAnimatedStyle(() => ({ width: `${line.value * 100}%` }));

  return (
    <View style={styles.wrap}>
      <View style={styles.photos}>
        {photos.map((p) => (
          <Photo key={p.key} photo={p} reduced={reduced} />
        ))}
      </View>
      <View style={styles.status}>
        <Text style={[text.heading, styles.title]} accessibilityLiveRegion="polite">
          Spotting ingredients...
        </Text>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, lineStyle]} />
        </View>
      </View>
    </View>
  );
}

function Photo({ photo, reduced }: { photo: ScanPhoto; reduced: boolean }) {
  const pop = useSharedValue(photo.done ? 1 : 0);

  useEffect(() => {
    if (!photo.done) pop.value = 0;
    else if (reduced) pop.value = 1;
    else pop.value = withSequence(withTiming(1.14, { duration: 220 }), withTiming(1, { duration: 130 }));
  }, [photo.done, pop, reduced]);

  const badge = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  return (
    <View accessible accessibilityLabel={`${photo.label} photo, ${photo.done ? "done" : "reading"}`}>
      <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
      <Animated.View style={[styles.badge, badge]}>
        <Check size={14} color={role.page} strokeWidth={2.6} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[8] },
  photos: { flexDirection: "row", gap: space[3] },
  photo: { width: WIDTH, height: HEIGHT, borderRadius: radii.card, backgroundColor: role.track },
  badge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 3,
    borderColor: role.page,
    backgroundColor: role.green,
    alignItems: "center",
    justifyContent: "center",
  },
  status: { alignSelf: "stretch", gap: space[3] },
  title: { color: role.ink, textAlign: "center" },
  track: { height: 3, borderRadius: 1.5, backgroundColor: role.track, overflow: "hidden" },
  fill: { height: 3, borderRadius: 1.5, backgroundColor: role.green },
});
