import type { ReactNode } from "react";
import { PixelRatio, Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronRight, Mail } from "lucide-react-native";
import { role, space, text } from "../../lib/theme";

/** Large text: the tag drops under the email instead of squeezing it */
const LARGE_TEXT = 1.35;

interface MemberRowProps {
  /** Circle: the person's initial, or the mail icon for a pending invite */
  initial?: string;
  pending?: boolean;
  title: string;
  /** Email under the name, or "Invite sent" */
  detail: string | null;
  /** Muted words on the right: "Owner", "You", "Owner · You" */
  tag?: string;
  /** Something to tap on the right, e.g. Cancel on a pending invite */
  trail?: ReactNode;
  /** Owner's view of another member: the row is a button with a chevron */
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Hairline under the row (off when it stands alone, e.g. at the top of the member sheet) */
  divider?: boolean;
}

/**
 * A household row, 68 tall: a 40 circle, name over email, and a tag, chevron or link on the right.
 * Also used for pending invites (paper circle with a mail icon) and in the invite review sheet.
 */
export function MemberRow({ initial, pending, title, detail, tag, trail, onPress, accessibilityLabel, divider = true }: MemberRowProps) {
  const large = PixelRatio.getFontScale() >= LARGE_TEXT;
  const tagText = tag ? <Text style={[text.small, styles.muted]}>{tag}</Text> : null;
  const body = (
    <>
      <View style={[styles.circle, { backgroundColor: pending ? role.paper : role.sand }]} accessible={false}>
        {pending ? (
          <Mail size={18} strokeWidth={1.8} color={role.muted} />
        ) : (
          // The circle is a fixed 40, so its letter doesn't grow with the text size (it's decoration; the name says who)
          <Text style={[text.smallStrong, { color: role.ink }]} maxFontSizeMultiplier={1}>
            {initial ?? "?"}
          </Text>
        )}
      </View>
      <View style={styles.words}>
        {/* Names may wrap at large text; an email (a pending invite's title) always ends in "…" instead */}
        <Text style={[text.strong, { color: role.ink }]} numberOfLines={large && !pending ? undefined : 1} ellipsizeMode="tail">
          {title}
        </Text>
        {detail ? (
          <Text style={[text.small, styles.muted]} numberOfLines={1} ellipsizeMode="tail">
            {detail}
          </Text>
        ) : null}
        {large ? tagText : null}
      </View>
      {large ? null : tagText}
      {trail}
      {onPress ? <ChevronRight size={20} strokeWidth={1.8} color={role.muted} /> : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [styles.row, !divider && styles.bare, pressed && { backgroundColor: role.sand }]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View style={[styles.row, !divider && styles.bare]} accessible={!trail} accessibilityLabel={trail ? undefined : accessibilityLabel}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: space[2],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  bare: { borderBottomWidth: 0 },
  circle: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  words: { flex: 1, minWidth: 0, gap: 2 },
  muted: { color: role.muted },
});
