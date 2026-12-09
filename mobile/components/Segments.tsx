import { View } from "react-native";
import { role } from "../lib/theme";

/** Progress when the number of steps is known: onboarding and Cook mode. */
export function Segments({ done, total, onNight = false }: { done: number; total: number; onNight?: boolean }) {
  return (
    <View
      style={{ flexDirection: "row", gap: 4 }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: total, now: done }}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: 3,
            borderRadius: 1.5,
            backgroundColor:
              i < done ? (onNight ? role.page : role.green) : onNight ? role.nightTrack : role.track,
          }}
        />
      ))}
    </View>
  );
}
