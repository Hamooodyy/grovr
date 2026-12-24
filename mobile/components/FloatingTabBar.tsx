import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { BottomTabBarProps } from "expo-router/tabs";
import { motion, role, shadows } from "../lib/theme";

export const PILL_HEIGHT = 68;
const MARKER_WIDTH = 28;
const SLIDE = { duration: motion.slide };

/** Floating pill tab bar. A green marker on the bottom edge slides to the selected tab; tabs with their own button (Cook) don't get one. */
export function FloatingTabBar({
  state,
  descriptors,
  navigation,
  insets,
}: BottomTabBarProps) {
  const [width, setWidth] = useState(0);
  const itemWidth = width / state.routes.length;
  const focusedOptions = descriptors[state.routes[state.index].key].options;
  const showMarker = !focusedOptions.tabBarButton;

  const x = useSharedValue(0);
  const opacity = useSharedValue(0);
  const placed = useSharedValue(false);

  useEffect(() => {
    if (!width) return;
    const target = itemWidth * state.index + (itemWidth - MARKER_WIDTH) / 2;
    if (showMarker) {
      // First placement jumps; later ones slide. Coming back from Cook slides from where it was hidden.
      x.value = placed.value ? withTiming(target, SLIDE) : target;
      placed.value = true;
    }
    opacity.value = withTiming(showMarker ? 1 : 0, SLIDE);
  }, [state.index, width, itemWidth, showMarker, x, opacity, placed]);

  const markerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: x.value }],
  }));

  return (
    <View style={[styles.wrapper, { paddingBottom: insets.bottom }]}>
      <View style={styles.pill}>
        {/* Measured here, inside the pill's outline and padding, so the marker lines up with the tabs */}
        <View
          style={styles.row}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        >
          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const focused = state.index === index;

            const onPress = () => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented)
                navigation.navigate(route.name, route.params);
            };
            const onLongPress = () =>
              navigation.emit({ type: "tabLongPress", target: route.key });

            if (options.tabBarButton) {
              return (
                <View key={route.key} style={styles.item}>
                  {options.tabBarButton({
                    onPress,
                    onLongPress,
                    "aria-selected": focused,
                    children: null,
                  })}
                </View>
              );
            }

            const label =
              typeof options.tabBarLabel === "function"
                ? options.tabBarLabel({
                    focused,
                    color: "",
                    position: "below-icon",
                    children: options.title ?? route.name,
                  })
                : null;
            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                onLongPress={onLongPress}
                accessibilityRole="tab"
                accessibilityLabel={options.title}
                accessibilityState={{ selected: focused }}
                style={[styles.item, styles.tab]}
              >
                {options.tabBarIcon?.({ focused, color: "", size: 24 })}
                {label}
              </Pressable>
            );
          })}
          <Animated.View
            pointerEvents="none"
            style={[styles.marker, markerStyle]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { backgroundColor: role.page, paddingHorizontal: 16 },
  pill: {
    height: PILL_HEIGHT,
    paddingHorizontal: 4,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: 1,
    borderColor: role.line,
    backgroundColor: role.page,
    ...shadows.bar,
  },
  row: { flex: 1, flexDirection: "row" },
  item: { flex: 1 },
  tab: { alignItems: "center", justifyContent: "center", gap: 4 },
  marker: {
    position: "absolute",
    bottom: -1,
    left: 0,
    width: MARKER_WIDTH,
    height: 3,
    borderRadius: 2,
    backgroundColor: role.green,
  },
});
