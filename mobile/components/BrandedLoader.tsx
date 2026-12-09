import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { role } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

/**
 * Startup loading screen: the Grovr logo in the exact center, the same size and place
 * as the native launch screen (expo-splash-screen imageWidth in app.json), so the handoff
 * is invisible. Still for the first 600 ms, then the shelves start stocking themselves.
 */

export const LOGO_SIZE = 220; // keep in sync with app.json → expo-splash-screen → imageWidth

export function BrandedLoader() {
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMoving(true), 600);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.container} accessibilityLabel="Loading Grovr">
      <GrovrLogo size={LOGO_SIZE} animate={moving ? "loop" : "none"} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: role.page,
  },
});
