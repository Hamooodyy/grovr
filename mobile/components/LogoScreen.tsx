import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { layout, role, space, text } from "../lib/theme";
import { GrovrLogo } from "./GrovrLogo";

export const LOGO_TOP = 176; // from the physical top of the screen, the same on every logo screen
export const LOGO_SIZE = 112;

interface LogoScreenProps {
  title: string;
  /** "display" (auth) or "title" (errors) */
  titleStyle?: "display" | "title";
  /** One sentence under the title, centered */
  sentence?: string;
  /** Space between the heading block and the content */
  headingGap?: number;
  /** Narrower title so a two-line heading breaks evenly, as the designs balance it */
  titleMaxWidth?: number;
  sentenceMaxWidth?: number;
  /** Pinned to the bottom of the screen */
  footer?: ReactNode;
  children?: ReactNode;
}

/** Centered moment: the 112 logo with its top 176 down, a centered heading, full-width content under it. */
export function LogoScreen({ title, titleStyle = "display", sentence, titleMaxWidth, sentenceMaxWidth, headingGap = space[8], footer, children }: LogoScreenProps) {
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.heading, { marginBottom: headingGap }]}>
          <View style={styles.logo}>
            <GrovrLogo size={LOGO_SIZE} />
          </View>
          <View style={styles.words}>
            <Text
              style={[text[titleStyle], styles.center, { color: role.ink }, titleMaxWidth ? { maxWidth: titleMaxWidth, alignSelf: "center" } : null]}
              accessibilityRole="header"
            >
              {title}
            </Text>
            {sentence ? (
              <Text
                style={[text.body, styles.center, { color: role.muted }, sentenceMaxWidth ? { maxWidth: sentenceMaxWidth, alignSelf: "center" } : null]}
              >
                {sentence}
              </Text>
            ) : null}
          </View>
        </View>
        {children}
        {footer ? <View style={styles.footer}>{footer}</View> : null}
      </ScrollView>
    </KeyboardAvoidingView>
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
  heading: { gap: space[6] },
  logo: { alignItems: "center" },
  words: { gap: space[2] },
  center: { textAlign: "center" },
  footer: { marginTop: "auto", paddingTop: space[6] },
});
