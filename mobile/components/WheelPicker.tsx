import { useEffect, useRef } from "react";
import { ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import * as Haptics from "expo-haptics";
import { radii, role, text } from "../lib/theme";

const ROW = 36;
const VISIBLE = 5; // rows shown; the middle one is the choice

interface WheelPickerProps<T extends string | number> {
  values: readonly T[];
  selected: T;
  onChange: (value: T) => void;
  label: string;
}

/** A flat scrolling list that snaps to rows, with a sand band behind the chosen value. */
export function WheelPicker<T extends string | number>({ values, selected, onChange, label }: WheelPickerProps<T>) {
  const scroll = useRef<ScrollView>(null);
  const index = Math.max(0, values.indexOf(selected));
  const last = useRef(index);

  // Keep the list on the chosen value when it changes from outside (the sheet reopening)
  useEffect(() => {
    scroll.current?.scrollTo({ y: index * ROW, animated: false });
    last.current = index;
  }, [index]);

  function settle(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y;
    const i = Math.min(values.length - 1, Math.max(0, Math.round(y / ROW)));
    // Snapping sometimes leaves the list resting between rows (e.g. a slow drag, or a bounce at
    // either end); finish the move so the chosen value always sits in the band
    if (Math.abs(y - i * ROW) > 0.5) scroll.current?.scrollTo({ y: i * ROW, animated: true });
    if (i !== last.current) {
      last.current = i;
      Haptics.selectionAsync().catch(() => {});
      onChange(values[i]);
    }
  }

  return (
    <View
      style={styles.wheel}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: String(selected) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        const next = index + (e.nativeEvent.actionName === "increment" ? 1 : -1);
        if (next >= 0 && next < values.length) onChange(values[next]);
      }}
    >
      <View style={styles.band} />
      <ScrollView
        ref={scroll}
        showsVerticalScrollIndicator={false}
        snapToInterval={ROW}
        decelerationRate="fast"
        contentOffset={{ x: 0, y: index * ROW }}
        contentContainerStyle={styles.content}
        // A scroll asked for before the rows are laid out (e.g. while a sheet is still opening)
        // can be dropped, leaving the chosen value off the band; line it up again once they exist
        onContentSizeChange={() => scroll.current?.scrollTo({ y: index * ROW, animated: false })}
        onMomentumScrollEnd={settle}
        onScrollEndDrag={(e) => {
          // A slow drag ends without momentum
          if (!e.nativeEvent.velocity?.y) settle(e);
        }}
      >
        {values.map((v, i) => (
          <View key={String(v)} style={styles.row}>
            <Text style={i === index ? styles.on : styles.off}>{String(v)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: { height: ROW * VISIBLE },
  band: {
    position: "absolute",
    left: 0,
    right: 0,
    top: ROW * Math.floor(VISIBLE / 2),
    height: ROW,
    borderRadius: radii.control,
    backgroundColor: role.sand,
  },
  content: { paddingVertical: ROW * Math.floor(VISIBLE / 2) },
  row: { height: ROW, alignItems: "center", justifyContent: "center" },
  on: { ...text.heading, color: role.ink },
  off: { ...text.body, color: role.muted },
});
