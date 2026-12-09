import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { ArrowUp } from "lucide-react-native";
import { fonts, motion, radii, role, space, text } from "../../lib/theme";

/**
 * Pieces shared by Ask Grovr and the Cook mode chat, so both read as one flow:
 * Grovr's opening bubble, food/ingredient tiles, the user's sand bubble, and the message box.
 */

/** Grovr speaks first: a paper bubble with a hairline, rising in. */
export function OpeningBubble({ message }: { message: string }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View entering={reduced ? undefined : FadeInDown.duration(motion.enter)} style={styles.opening}>
      <Text style={[text.heading, styles.openingText]} accessibilityRole="header">
        {message}
      </Text>
    </Animated.View>
  );
}

export interface TileItem {
  key: string;
  name: string;
  /** Under the name: "Today", "2 days" (clay), or an amount (muted) */
  detail: string;
  detailTone?: "clay" | "muted";
}

/** Tappable tiles of what matters now. They toggle, combine, and fill the message box; they never send. */
export function ChatTiles({ items, picked, onToggle }: { items: TileItem[]; picked: string[]; onToggle: (key: string) => void }) {
  const reduced = useReducedMotion();
  if (items.length === 0) return null;
  return (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(motion.enter).delay(120)}
      style={styles.tiles}
    >
      {items.map((item) => {
        const on = picked.includes(item.key);
        return (
          <Pressable
            key={item.key}
            onPress={() => onToggle(item.key)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${item.name}, ${item.detail}`}
            style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && { transform: [{ translateY: 2 }] }]}
          >
            <Text style={[text.label, { color: on ? role.page : role.ink }]}>{item.name}</Text>
            <Text
              style={[
                item.detailTone === "muted" ? text.small : text.smallStrong,
                { color: on ? role.mist : item.detailTone === "muted" ? role.muted : role.clay },
              ]}
            >
              {item.detail}
            </Text>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}

/** The user's message: sand, right-aligned, up to 82% wide. */
export function UserBubble({ children }: { children: string }) {
  return (
    <View style={styles.user}>
      <Text style={[text.body, { color: role.ink }]}>{children}</Text>
    </View>
  );
}

interface ChatInputProps {
  value: string;
  onChangeText: (t: string) => void;
  onSend: () => void;
  placeholder?: string;
  editable?: boolean;
  canSend: boolean;
}

/** Message box, 52 square send (sand when empty, green with text), and the allergy note. */
export function ChatInput({ value, onChangeText, onSend, placeholder = "Ask Grovr", editable = true, canSend }: ChatInputProps) {
  return (
    <View style={styles.inputBlock}>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={role.muted}
          style={[text.body, styles.input]}
          multiline
          maxLength={500}
          editable={editable}
          onSubmitEditing={onSend}
          submitBehavior="submit"
          returnKeyType="send"
          accessibilityLabel="Message"
        />
        <Pressable
          onPress={onSend}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          style={({ pressed }) => [styles.send, canSend && styles.sendOn, pressed && { transform: [{ translateY: 2 }] }]}
        >
          <ArrowUp size={22} strokeWidth={1.6} color={canSend ? role.page : role.muted} />
        </Pressable>
      </View>
      <Text style={[text.small, styles.note]}>AI can make mistakes. Check labels for allergies.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  opening: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderTopLeftRadius: 4,
    borderTopRightRadius: radii.card,
    borderBottomRightRadius: radii.card,
    borderBottomLeftRadius: radii.card,
    backgroundColor: role.paper,
    borderWidth: 1,
    borderColor: role.line,
  },
  // heading size at weight 500, with a little more line height for a sentence
  openingText: { color: role.ink, fontFamily: fonts.medium, lineHeight: 28 },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  tile: {
    height: 64,
    paddingHorizontal: space[4],
    justifyContent: "center",
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
  },
  tileOn: { backgroundColor: role.green, borderColor: role.green },
  user: {
    alignSelf: "flex-end",
    maxWidth: "82%",
    paddingVertical: 12,
    paddingHorizontal: space[4],
    borderTopLeftRadius: radii.card,
    borderTopRightRadius: radii.card,
    borderBottomRightRadius: 4,
    borderBottomLeftRadius: radii.card,
    backgroundColor: role.sand,
  },
  inputBlock: { gap: 10 },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: space[2] },
  input: {
    flex: 1,
    minHeight: 52,
    maxHeight: 120,
    paddingHorizontal: space[4],
    paddingTop: 14,
    paddingBottom: 14,
    borderWidth: 1,
    borderColor: role.outline,
    borderRadius: radii.control,
    backgroundColor: role.paper,
    color: role.ink,
  },
  send: { width: 52, height: 52, borderRadius: radii.control, backgroundColor: role.sand, alignItems: "center", justifyContent: "center" },
  sendOn: { backgroundColor: role.green },
  note: { color: role.muted, textAlign: "center" },
});
