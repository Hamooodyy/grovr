import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { colors } from "../lib/theme";
import logo from "../assets/logo.png";

/**
 * Startup loading screen: the Grovr logo centered on the app background,
 * softly pulsing. Same size and position as the native launch screen
 * (expo-splash-screen imageWidth in app.json), so the handoff is invisible.
 */

export const LOGO_SIZE = 160; // keep in sync with app.json → expo-splash-screen → imageWidth

export function BrandedLoader() {
  const opacity = useSharedValue(1);

  useEffect(() => {
    // Wait a beat before pulsing, so quick loads just show the logo
    const t = setTimeout(() => {
      opacity.value = withRepeat(withTiming(0.55, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    }, 600);
    return () => clearTimeout(t);
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View style={styles.container} accessibilityLabel="Loading Grovr">
      <Animated.Image source={logo} style={[styles.logo, style]} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.bg,
  },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
  },
});
