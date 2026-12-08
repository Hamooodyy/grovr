import { Pressable, StyleSheet, Text, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { ChevronRight, Sparkles } from "lucide-react-native";
import { colors, fonts, radii } from "../lib/theme";

/** "Ask for a recipe..." bar that opens the recipe chat. Used on Home and the Cook tab. */
export function AskBar({ style }: { style?: ViewStyle }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push("/recipe-chat")}
      style={({ pressed }) => [styles.bar, style, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel="Ask for a recipe"
    >
      <Sparkles size={18} color={colors.cta.DEFAULT} />
      <Text style={styles.text}>Ask for a recipe...</Text>
      <ChevronRight size={18} color={colors.neutral[500]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    backgroundColor: colors.surface,
  },
  text: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.neutral[600],
  },
});
