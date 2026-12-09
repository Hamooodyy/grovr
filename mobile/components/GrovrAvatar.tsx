import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

/** The small mark and Grovr's name, above Grovr's replies in the recipe and cooking chats. */
export function GrovrAvatar({ size = 24 }: { size?: number }) {
  return (
    <View style={styles.row} accessible accessibilityLabel="Grovr says">
      <GrovrLogo size={size} />
      <Text style={[text.smallStrong, { color: role.ink }]}>Grovr</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space[2] },
});
