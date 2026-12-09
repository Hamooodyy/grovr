import { useEffect, useRef } from "react";
import { Animated, Text, StyleSheet } from "react-native";
import { layout, motion, radii, role, text } from "../lib/theme";

interface ToastProps {
  message: string;
  visible: boolean;
  onDismiss: () => void;
  duration?: number;
}

/** "It worked", without stopping you: ink, fades in, stays 4 seconds. */
export function Toast({ message, visible, onDismiss, duration = motion.toast }: ToastProps) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();

      const timer = setTimeout(() => {
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start(() => onDismiss());
      }, duration);

      return () => clearTimeout(timer);
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.toast, { opacity }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Text style={styles.text}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: "absolute",
    bottom: layout.tabBarHeight + 32,
    alignSelf: "center",
    backgroundColor: role.toast,
    borderRadius: radii.control,
    paddingVertical: 12,
    paddingHorizontal: 20,
    zIndex: 999,
  },
  text: { ...text.smallMedium, color: role.paper },
});
