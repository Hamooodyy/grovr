import { Image, StyleSheet, Text, View } from "react-native";
import { colors, fonts } from "../lib/theme";
import logo from "../assets/logo.png";

/** The Grovr logo and name shown above Grovr's replies in the recipe and cooking chats. */
export function GrovrAvatar({ size = 24 }: { size?: number }) {
  return (
    <View style={styles.row}>
      <Image
        source={logo}
        style={{ width: size, height: size }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      <Text style={styles.name}>Grovr</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  name: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.neutral[700],
  },
});
