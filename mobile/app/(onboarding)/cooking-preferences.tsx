import { useRouter, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button } from "../../components/Button";
import { OptionList } from "../../components/OptionList";
import { OptionRow } from "../../components/OptionRow";
import { OnboardingStep, Question } from "../../components/OnboardingStep";
import { Tiles } from "../../components/Tiles";
import { usePreview } from "../../lib/dev-preview";

const FREQUENCY_OPTIONS = [
  { value: "daily", label: "Almost every day" },
  { value: "few_times", label: "A few times a week" },
  { value: "once_twice", label: "1–2 times a week" },
  { value: "not_often", label: "Not often" },
] as const;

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
    likes: string;
    dislikes: string;
    restrictions: string;
  }>();
  const [frequency, setFrequency] = useState<string | null>(preview ? "few_times" : null);
  const [times, setTimes] = useState<string[]>(preview ? ["30", "45_60"] : []);
  const [servings, setServings] = useState<string | null>(preview ? "2" : null);

  function toggleTime(value: string) {
    setTimes((prev) => (prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]));
  }

  const canContinue = frequency && times.length > 0 && servings;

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
              pathname: "/(onboarding)/scan",
              params: {
                ...params,
                frequency,
                cookingTimes: JSON.stringify(times),
                servingSize: servings,
              },
            });
          }}
        />
      }
    >
      <Question title="How often do you cook?" first>
        <OptionList>
          {FREQUENCY_OPTIONS.map((opt) => (
            <OptionRow
              key={opt.value}
              label={opt.label}
              selected={frequency === opt.value}
              onPress={() => setFrequency(opt.value)}
            />
          ))}
        </OptionList>
      </Question>

      <Question title="How much time do you want to spend cooking?">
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
