import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from "react-native-reanimated";
import { motion, role, space, text } from "../lib/theme";

interface TabsProps<T extends string> {
  items: ReadonlyArray<{ key: T; label: string }>;
  selected: T;
  onSelect: (key: T) => void;
}

type Box = { x: number; width: number };
const SLIDE = { duration: motion.slide };

/**
 * The only tab control inside a screen. For a second level, use Chips under it.
 * One underline slides to the selected tab and takes its width, like the tab bar's marker.
 */
export function Tabs<T extends string>({ items, selected, onSelect }: TabsProps<T>) {
  const reduceMotion = useReducedMotion();
  const [boxes, setBoxes] = useState<Partial<Record<T, Box>>>({});

  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useSharedValue(false);

  useEffect(() => {
    const box = boxes[selected];
    if (!box) return;
    // First placement jumps; later ones slide
    if (placed.value && !reduceMotion) {
      x.value = withTiming(box.x, SLIDE);
      width.value = withTiming(box.width, SLIDE);
    } else {
      x.value = box.x;
      width.value = box.width;
    }
    placed.value = true;
  }, [boxes, selected, reduceMotion, x, width, placed]);

  const underline = useAnimatedStyle(() => ({
    opacity: placed.value ? 1 : 0,
    width: width.value,
    transform: [{ translateX: x.value }],
  }));

  function measure(key: T, e: LayoutChangeEvent) {
    const { x: bx, width: bw } = e.nativeEvent.layout;
    setBoxes((prev) => (prev[key]?.x === bx && prev[key]?.width === bw ? prev : { ...prev, [key]: { x: bx, width: bw } }));
  }

  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {items.map(({ key, label }) => {
        const on = key === selected;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            onLayout={(e) => measure(key, e)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={styles.tab}
          >
            <Text style={[on ? text.strong : text.label, { color: on ? role.ink : role.muted }]}>{label}</Text>
          </Pressable>
        );
      })}
      <Animated.View pointerEvents="none" style={[styles.underline, underline]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", gap: space[6], borderBottomWidth: 1, borderBottomColor: role.line },
  tab: { height: 48, justifyContent: "center", marginBottom: -1 },
  // Sits over the hairline, as the selected tab's 2-point border did
  underline: { position: "absolute", left: 0, bottom: -1, height: 2, backgroundColor: role.ink },
});
