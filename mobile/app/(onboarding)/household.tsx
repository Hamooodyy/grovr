import { useRouter } from "expo-router";
import { useState } from "react";
import { Button } from "../../components/Button";
import { OptionList } from "../../components/OptionList";
import { OptionRow } from "../../components/OptionRow";
import { OnboardingStep, Question } from "../../components/OnboardingStep";
import { Tiles } from "../../components/Tiles";
import { usePreview } from "../../lib/dev-preview";

const HOUSEHOLD_OPTIONS = [
  { value: "just_me", label: "Just me" },
  { value: "plus_one", label: "Me + one" },
  { value: "family", label: "Family" },
  { value: "roommates", label: "Roommates" },
] as const;

const FREQUENCY_OPTIONS = [
  { value: "daily", label: "Almost every day" },
  { value: "few_times", label: "A few times a week" },
  { value: "once_twice", label: "1–2 times a week" },
  { value: "not_often", label: "Not often" },
] as const;

export default function HouseholdScreen() {
  const router = useRouter();
  const preview = usePreview();
  const [household, setHousehold] = useState<string | null>(preview ? "plus_one" : null);
  const [frequency, setFrequency] = useState<string | null>(preview ? "few_times" : null);

  const canContinue = household && frequency;

  return (
    <OnboardingStep
      step={1}
      footer={
        <Button
          title="Continue"
          disabled={!canContinue}
          onPress={() => {
            if (!canContinue) return;
            router.push({
              pathname: "/(onboarding)/food-preferences",
              params: { household, frequency },
            });
          }}
        />
      }
    >
      <Question title="Who's cooking?" first>
        <Tiles options={HOUSEHOLD_OPTIONS} selected={household} onSelect={setHousehold} />
      </Question>

      <Question title="How often do you cook?">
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
    </OnboardingStep>
  );
}
