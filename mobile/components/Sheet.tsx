import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { SlideInDown, useReducedMotion } from "react-native-reanimated";
import { layout, motion, radii, role, space, text } from "../lib/theme";

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

/** Bottom sheet: page color, 24 top corners, handle, heading title. The scrim fades while the sheet rises. */
export function Sheet({ visible, onClose, title, children }: SheetProps) {
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View entering={reduced ? undefined : SlideInDown.duration(motion.enter)} style={styles.sheet}>
          <View style={styles.handle} />
          {title ? (
            <Text style={[text.heading, styles.title]} accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: role.scrim },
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
