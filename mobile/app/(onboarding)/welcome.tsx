import { useRouter } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Check } from "lucide-react-native";
import { layout, role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { GrovrLogo } from "../../components/GrovrLogo";
import { LOGO_SIZE, LOGO_TOP } from "../../components/LogoScreen";

const BENEFITS = [
  "Cook with what you've got",
  "Buy only what you need",
  "Forget about asking “what’s for dinner?”",
] as const;

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} bounces={false} showsVerticalScrollIndicator={false}>
        <View style={styles.logo}>
          <GrovrLogo size={LOGO_SIZE} animate="welcome" />
        </View>

        <View style={styles.words}>
          <Text style={[text.hero, styles.center, { color: role.ink }]} accessibilityRole="header">
            Your kitchen, simplified.
          </Text>
          <Text style={[text.body, styles.center, { color: role.muted }]}>
            Tell us what's in your kitchen and what you like. We'll handle the rest.
          </Text>
        </View>

        <View style={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <View key={benefit} style={styles.benefit}>
              <Check size={22} strokeWidth={2.2} color={role.green} />
              <Text style={[text.label, { color: role.ink }]}>{benefit}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Let's go" onPress={() => router.push("/(onboarding)/household")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: role.page },
  content: {
    flexGrow: 1,
    paddingTop: LOGO_TOP,
    paddingHorizontal: layout.screenGutter,
    paddingBottom: space[6],
  },
  // The space under the logo grows, so the words sit just above the button
  logo: { alignItems: "center", marginBottom: "auto", paddingBottom: space[8] },
  words: { gap: space[4], marginBottom: space[8] },
  center: { textAlign: "center" },
  benefits: { gap: space[4], alignSelf: "center" },
  benefit: { flexDirection: "row", alignItems: "center", gap: space[3] },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom },
});
