import { useRouter, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { RestrictionsPicker } from "../../components/RestrictionsPicker";
import { OnboardingStep, Question } from "../../components/OnboardingStep";
import { usePreview } from "../../lib/dev-preview";

const FOOD_LIKES = [
  "Chicken",
  "Beef",
  "Seafood",
  "Vegetables",
  "Pasta",
  "Rice",
  "Mexican",
  "Asian",
  "Mediterranean",
  "Italian",
  "Healthy & light",
  "Comfort food",
] as const;

export default function FoodPreferencesScreen() {
  const router = useRouter();
  const preview = usePreview();
  const params = useLocalSearchParams<{
    household: string;
    frequency: string;
  }>();
  const [likes, setLikes] = useState<string[]>(preview ? ["Chicken", "Vegetables", "Pasta", "Mediterranean"] : []);
  const [restrictions, setRestrictions] = useState<string[]>(preview ? ["Dairy-free"] : []);
  // "Other" restrictions (allergies, foods they never eat): saved as type "dislike", a hard rule
  const [dislikes, setDislikes] = useState<string[]>(preview ? ["Shellfish"] : []);

  function toggleLike(item: string) {
    setLikes((prev) => (prev.includes(item) ? prev.filter((l) => l !== item) : [...prev, item]));
  }

  function toggleRestriction(item: string) {
    setRestrictions((prev) => (prev.includes(item) ? prev.filter((r) => r !== item) : [...prev, item]));
  }

  const canContinue = likes.length > 0;

  return (
    <OnboardingStep
      step={2}
      footer={
        <Button
          title="Continue"
          disabled={!canContinue}
          onPress={() => {
            if (!canContinue) return;
            router.push({
              pathname: "/(onboarding)/cooking-preferences",
              params: {
                ...params,
                likes: JSON.stringify(likes),
                dislikes: JSON.stringify(dislikes),
                restrictions: JSON.stringify(restrictions),
              },
            });
          }}
        />
      }
    >
      <Question title="What do you like to eat?" first>
        <View style={styles.chips}>
          {FOOD_LIKES.map((item) => (
            <Chip key={item} label={item} selected={likes.includes(item)} onPress={() => toggleLike(item)} />
          ))}
        </View>
      </Question>

      <Question title="Any dietary restrictions?">
        <RestrictionsPicker
          selected={restrictions}
          onToggle={toggleRestriction}
          others={dislikes}
          onAddOther={(name) => setDislikes((prev) => [...prev, name])}
          onRemoveOther={(name) => setDislikes((prev) => prev.filter((d) => d !== name))}
        />
      </Question>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
});
