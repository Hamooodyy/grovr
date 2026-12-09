import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { layout, motion, radii, role, space, text } from "../lib/theme";

interface SheetFrameProps {
  visible: boolean;
  onClose: () => void;
  /** Extra style for the sheet itself, such as a fixed top for a tall sheet */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * The moving parts of every sheet: the scrim fades while the sheet rises in 280 ms,
 * and both leave in 200 ms before the modal closes. Instant with Reduce Motion.
 */
export function SheetFrame({ visible, onClose, style, children }: SheetFrameProps) {
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const shown = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      shown.value = withTiming(1, { duration: reduced ? 0 : motion.enter, easing: Easing.out(Easing.cubic) });
    } else {
      shown.value = withTiming(0, { duration: reduced ? 0 : motion.exit, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(setMounted, false);
      });
    }
  }, [visible, reduced, shown]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - shown.value) * height }] }));

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Animated.View style={[styles.scrim, scrimStyle]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityLabel="Close" />
        </Animated.View>
        <Animated.View style={[styles.sheet, style, sheetStyle]}>{children}</Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Bottom sheet: page color, 24 top corners, handle, heading title. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  return (
    <SheetFrame visible={visible} onClose={onClose}>
      <View style={styles.handle} />
      {title ? (
        <Text style={[text.heading, styles.title]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: role.scrim },
  fill: { flex: 1 },
  sheet: {
    backgroundColor: role.page,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: layout.screenGutter,
    paddingTop: space[3],
    paddingBottom: 40,
  },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: role.faint, alignSelf: "center", marginBottom: space[4] },
  title: { color: role.ink, marginBottom: 20 },
});
