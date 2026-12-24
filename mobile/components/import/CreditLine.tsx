import { Linking, Pressable, StyleSheet, Text } from "react-native";
import { Link } from "lucide-react-native";
import { role, text } from "../../lib/theme";

/** "From @lindsay.cooks on TikTok", "From NYT Cooking": opens the original in the browser. */
export function creditText(name: string, url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname;
  } catch {
    /* no host: just the name */
  }
  return /(^|\.)tiktok\.com$/i.test(host) ? `From ${name} on TikTok` : `From ${name}`;
}

export function CreditLine({ name, url }: { name: string; url: string }) {
  const label = creditText(name, url);
  return (
    <Pressable
      onPress={() => Linking.openURL(url).catch(() => {})}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint="Opens the original"
      hitSlop={8}
      style={styles.wrap}
    >
      {({ pressed }) => (
        <>
          <Link size={16} strokeWidth={1.8} color={pressed ? role.greenPressed : role.green} />
          <Text style={[text.smallStrong, styles.label, pressed && { color: role.greenPressed }]} numberOfLines={1}>
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, alignSelf: "flex-start", maxWidth: "100%" },
  label: {
    color: role.green,
    textDecorationLine: "underline",
    textDecorationColor: role.green,
    flexShrink: 1,
  },
});
