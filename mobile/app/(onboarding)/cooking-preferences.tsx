import { useRouter, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button } from "../../components/Button";
import { OptionList } from "../../components/OptionList";
import { OptionRow } from "../../components/OptionRow";
import { OnboardingStep, Question } from "../../components/OnboardingStep";
import { Tiles } from "../../components/Tiles";
import { usePreview } from "../../lib/dev-preview";

const TIME_OPTIONS = [
  { value: "15_20", label: "15–20 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "45_60", label: "45–60 minutes" },
  { value: "depends", label: "Depends on the day" },
] as const;

const SERVING_OPTIONS = [
  { value: "1", label: "1 serving" },
  { value: "2", label: "2 servings" },
  { value: "3_4", label: "3–4 servings" },
  { value: "5_plus", label: "5+ servings" },
] as const;

export default function CookingPreferencesScreen() {
  const router = useRouter();
  const preview = usePreview();
  const params = useLocalSearchParams<{
    household: string;
    frequency: string;
    likes: string;
    dislikes: string;
    restrictions: string;
  }>();
  const [times, setTimes] = useState<string[]>(preview ? ["30", "45_60"] : []);
  const [servings, setServings] = useState<string | null>(preview ? "2" : null);

  function toggleTime(value: string) {
    setTimes((prev) => (prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]));
  }

  const canContinue = times.length > 0 && servings;

  return (
    <OnboardingStep
      step={3}
      footer={
        <Button
          title="Continue"
          disabled={!canContinue}
          onPress={() => {
            if (!canContinue) return;
            router.push({
              pathname: "/(onboarding)/scan",
              params: {
                ...params,
                cookingTimes: JSON.stringify(times),
                servingSize: servings,
              },
            });
          }}
        />
      }
    >
      <Question title="What's dinner usually like?" first>
        <OptionList>
          {TIME_OPTIONS.map((opt) => (
            <OptionRow
              key={opt.value}
              kind="check"
              label={opt.label}
              selected={times.includes(opt.value)}
              onPress={() => toggleTime(opt.value)}
            />
          ))}
        </OptionList>
      </Question>

      <Question title="How much do you usually make?">
        <Tiles options={SERVING_OPTIONS} selected={servings} onSelect={setServings} />
      </Question>
    </OnboardingStep>
  );
}
