import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { ArrowRight, MessageCircle } from "lucide-react-native";
import { radii, role, space, text } from "../lib/theme";

/** "Ask for something else" box that opens the recipe chat. Used on Home and the Cook tab. */
export function AskBar({ style, label = "Ask for something else" }: { style?: StyleProp<ViewStyle>; label?: string }) {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push("/recipe-chat")}
      style={({ pressed }) => [styles.bar, pressed && { backgroundColor: role.sand }, style]}
      accessibilityRole="button"
      accessibilityLabel="Ask Grovr for a recipe"
    >
      <MessageCircle size={22} strokeWidth={1.6} color={role.green} />
      <Text style={[text.body, styles.text]}>{label}</Text>
      <View style={styles.send}>
        <ArrowRight size={20} strokeWidth={1.6} color={role.page} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingLeft: space[4],
    paddingRight: space[2],
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
  },
  text: { flex: 1, color: role.muted },
  send: { width: 44, height: 44, borderRadius: radii.control, backgroundColor: role.green, alignItems: "center", justifyContent: "center" },
});
