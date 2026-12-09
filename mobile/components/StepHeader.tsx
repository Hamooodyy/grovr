import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { layout, role, space, text } from "../lib/theme";
import { BackButton } from "./BackButton";
import { Segments } from "./Segments";

interface StepHeaderProps {
  step: number;
  total?: number;
  /** Defaults to router.back() */
  onBack?: () => void;
}

/** Onboarding header: back chevron, "Step 2 of 6", and a segment per step. */
export function StepHeader({ step, total = 6, onBack }: StepHeaderProps) {
  const router = useRouter();
  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <BackButton onPress={onBack ?? (() => router.back())} />
        <Text style={[text.small, { color: role.muted }]}>
          Step {step} of {total}
        </Text>
      </View>
      <Segments done={step} total={total} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: layout.screenTop - space[2],
    paddingHorizontal: layout.screenGutter,
    gap: space[3],
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
