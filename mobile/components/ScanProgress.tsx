import { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { layout, radii, role, space, text } from "../lib/theme";

/**
 * Loading screen while a kitchen photo is analyzed.
 * Same pattern as the Recipes tab: status text that changes in stages over a progress bar.
 * Timed for scans that usually take 15-20s; the bar creeps toward 92% and only
 * fills completely when `finished` turns true.
 */

const STAGES = [
  { text: "Looking at your photo...", at: 0, to: 0.2, duration: 2000 },
  { text: "Spotting ingredients...", at: 2000, to: 0.5, duration: 6000 },
  { text: "Reading labels...", at: 8000, to: 0.75, duration: 8000 },
  { text: "Sorting it all out...", at: 16000, to: 0.92, duration: 14000 },
];

interface ScanProgressProps {
  photoUri: string;
  finished: boolean;
}

export function ScanProgress({ photoUri, finished }: ScanProgressProps) {
  const [stage, setStage] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timers = STAGES.map((s, i) =>
      setTimeout(() => {
        setStage(i);
        Animated.timing(progress, { toValue: s.to, duration: s.duration, useNativeDriver: false }).start();
      }, s.at)
    );
    return () => timers.forEach(clearTimeout);
  }, [progress]);

  useEffect(() => {
    if (finished) {
      progress.stopAnimation();
      Animated.timing(progress, { toValue: 1, duration: 300, useNativeDriver: false }).start();
    }
  }, [finished, progress]);

  return (
    <View style={styles.container}>
      <View style={styles.block}>
        <Image
          source={{ uri: photoUri || undefined }}
          style={styles.photo}
          resizeMode="cover"
          accessibilityLabel="Your photo"
        />
        <View style={styles.status}>
          <Text style={[text.heading, { color: role.ink }]} accessibilityLiveRegion="polite">
            {STAGES[stage].text}
          </Text>
          <View style={styles.track}>
            <Animated.View
              style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  block: { alignItems: "center", gap: space[8] },
  photo: { width: 270, height: 360, borderRadius: radii.card, backgroundColor: role.track },
  status: { alignSelf: "stretch", gap: space[3] },
  track: { height: 3, borderRadius: 1.5, backgroundColor: role.track, overflow: "hidden" },
  fill: { height: 3, borderRadius: 1.5, backgroundColor: role.green },
});
