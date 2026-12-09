import { useRouter, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { PillInput } from "../../components/PillInput";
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
  const [dislikeText, setDislikeText] = useState("");
  const [dislikes, setDislikes] = useState<string[]>(preview ? ["Shellfish", "Cilantro"] : []);

  function toggleLike(item: string) {
    setLikes((prev) => (prev.includes(item) ? prev.filter((l) => l !== item) : [...prev, item]));
  }

  function addDislike() {
    const trimmed = dislikeText.trim();
    if (trimmed && !dislikes.includes(trimmed)) {
      setDislikes((prev) => [...prev, trimmed]);
      setDislikeText("");
    }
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

      <Question title="Anything you don't eat?">
        <View style={styles.dislikes}>
          <PillInput
            label="Food you don't eat"
            value={dislikeText}
            onChangeText={setDislikeText}
            onSubmit={addDislike}
            placeholder="Shellfish, gluten, cilantro"
          />
          {dislikes.length > 0 && (
            <View style={styles.chips}>
              {dislikes.map((item) => (
                <Chip
                  key={item}
                  label={item}
                  removable
                  onPress={() => setDislikes((prev) => prev.filter((d) => d !== item))}
                />
              ))}
            </View>
          )}
        </View>
      </Question>
    </OnboardingStep>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  dislikes: { gap: space[3] },
});
