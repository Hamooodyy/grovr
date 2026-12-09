import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { layout, role, space, text } from "../lib/theme";
import { StepHeader } from "./StepHeader";

interface OnboardingStepProps {
  step: number;
  total?: number;
  onBack?: () => void;
  /** Fixed to the bottom: the main action */
  footer: ReactNode;
  children: ReactNode;
}

/** Onboarding question screen: step header, scrolling questions, fixed footer button. */
export function OnboardingStep({ step, total, onBack, footer, children }: OnboardingStepProps) {
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StepHeader step={step} total={total} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </KeyboardAvoidingView>
  );
}

/** A question: title, then its answers 16 below. Questions after the first sit 40 below the last. */
export function Question({ title, first = false, children }: { title: string; first?: boolean; children: ReactNode }) {
  return (
    <View style={{ marginTop: first ? space[8] : 40 }}>
      <Text style={[text.title, styles.title]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: role.page },
  scroll: { paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  title: { color: role.ink, marginBottom: space[4] },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom },
});
