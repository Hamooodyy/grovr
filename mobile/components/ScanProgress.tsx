import { useEffect, useRef, useState } from "react";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radii, type as typ } from "../lib/theme";

/**
 * Loading screen while a kitchen photo is analyzed.
 * Same pattern as the Recipes tab: status text that changes in stages over a progress bar.
 * Timed for scans that usually take 15-20s; the bar creeps toward 92% and only
 * fills completely when `finished` turns true.
 */

const STAGES = [
  { text: (area: string) => `Looking at your ${area}...`, at: 0, to: 0.2, duration: 2000 },
  { text: () => "Spotting ingredients...", at: 2000, to: 0.5, duration: 6000 },
  { text: () => "Reading labels...", at: 8000, to: 0.75, duration: 8000 },
  { text: () => "Sorting it all out...", at: 16000, to: 0.92, duration: 14000 },
];

interface ScanProgressProps {
  photoUri: string;
  areaLabel: string; // e.g. "fridge", "spice rack"
  finished: boolean;
}

export function ScanProgress({ photoUri, areaLabel, finished }: ScanProgressProps) {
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
      <Image source={{ uri: photoUri }} style={styles.photo} resizeMode="cover" />
      <Text style={styles.stageText}>{STAGES[stage].text(areaLabel)}</Text>
      <View style={styles.progressBg}>
        <Animated.View
          style={[
            styles.progressFill,
            { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) },
          ]}
        />
      </View>
      <Text style={styles.hint}>This usually takes 15–20 seconds.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  photo: {
    width: "80%",
    aspectRatio: 3 / 4,
    borderRadius: radii.lg,
    marginBottom: 28,
    opacity: 0.9,
  },
  stageText: {
    ...typ.h4,
    color: colors.text,
    marginBottom: 20,
    textAlign: "center",
  },
  progressBg: {
    width: "80%",
    height: 6,
    backgroundColor: colors.neutral[300],
    borderRadius: radii.pill,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
  },
  hint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.neutral[600],
    marginTop: 14,
  },
});
