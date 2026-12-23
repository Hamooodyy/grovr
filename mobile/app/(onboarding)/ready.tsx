import { useAuth } from "@clerk/expo";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { updateOnboarding } from "../../lib/api";
import { useOnboarding } from "../_layout";
import { layout, role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { GrovrLogo } from "../../components/GrovrLogo";
import { LOGO_SIZE, LOGO_TOP, LogoScreen } from "../../components/LogoScreen";
import { ProgressLine } from "../../components/ProgressLine";
import { usePreview } from "../../lib/dev-preview";

// Keep the loading screen up long enough to read, even when the save is instant
const MIN_LOADING_MS = 1500;

export default function ReadyScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const { markOnboardingDone } = useOnboarding();
  const params = useLocalSearchParams<{
    household: string;
    frequency: string;
    likes: string;
    dislikes: string;
    restrictions: string;
    cookingTimes: string;
    servingSize: string;
  }>();

  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const preview = usePreview();

  useEffect(() => {
    // A preview never saves: it would mark the signed-in account's onboarding done
    if (preview) return;
    run();
  }, []);

  async function run() {
    const startedAt = Date.now();
    try {
      setError("");
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");

      const likes: string[] = JSON.parse(params.likes || "[]");
      const dislikes: string[] = JSON.parse(params.dislikes || "[]");
      const restrictions: string[] = JSON.parse(params.restrictions || "[]");
      const cookingTimes: string[] = JSON.parse(params.cookingTimes || "[]");

      const preferences = [
        ...likes.map((p) => ({ preference: p, type: "like" })),
        ...dislikes.map((p) => ({ preference: p, type: "dislike" })),
        ...restrictions.map((p) => ({ preference: p, type: "restriction" })),
      ];

      await updateOnboarding(token, {
        householdType: params.household,
        cookingFrequency: params.frequency,
        cookingTimes,
        servingSize: params.servingSize,
        preferences,
        onboardingDone: true,
      });

      const remaining = MIN_LOADING_MS - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((r) => setTimeout(r, remaining));

      setSaved(true);
      markOnboardingDone();
      router.replace("/(tabs)");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save";
      setError(msg);
    }
  }

  if (error) {
    return (
      <LogoScreen title="Something went wrong" titleStyle="title" sentence={error} headingGap={space[6]}>
        <Button title="Try again" onPress={run} />
      </LogoScreen>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.logo}>
        <GrovrLogo size={LOGO_SIZE} animate="loop" />
      </View>
      <Text style={[text.title, styles.title]} accessibilityLiveRegion="polite">
        Setting up your kitchen...
      </Text>
      <ProgressLine done={saved} creepMs={MIN_LOADING_MS} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    paddingTop: LOGO_TOP,
    paddingHorizontal: layout.screenGutter,
    gap: space[6],
    backgroundColor: role.page,
  },
  logo: { alignItems: "center" },
  title: { color: role.ink, textAlign: "center" },
});
