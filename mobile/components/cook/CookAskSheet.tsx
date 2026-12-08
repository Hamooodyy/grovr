import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { ArrowUp, Check, Leaf, X } from "lucide-react-native";
import { ApiError, askCookChat, type RecipeIngredient } from "../../lib/api";
import { applySwap, updateCook, type CookMessage } from "../../lib/cook-session";
import { colors, fonts, radii, type as typ, layout } from "../../lib/theme";
import { TypingIndicator } from "../chat/TypingIndicator";

/** Bottom sheet for asking questions while cooking. Knows the recipe and the current step. */

const THINKING_LINES = ["Thinking...", "Checking the recipe..."];

const QUICK_QUESTIONS = [
  "How do I know it's done?",
  "What should it look like?",
  "Swap an ingredient",
  "I'm missing something",
];

interface CookAskSheetProps {
  visible: boolean;
  onClose: () => void;
  stepIndex: number;
  recipe: { title: string; servings: number; ingredients: RecipeIngredient[]; instructions: string[] };
  messages: CookMessage[];
}

type Status = "idle" | "sending" | "error" | "limit";

export function CookAskSheet({ visible, onClose, stepIndex, recipe, messages }: CookAskSheetProps) {
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(t);
  }, [messages, status, visible]);

  async function send(conversation: CookMessage[]) {
    setStatus("sending");
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const data = await askCookChat(token, {
        recipe,
        stepIndex,
        messages: conversation.slice(-8).map(({ role, content }) => ({ role, content })),
      });
      updateCook({ messages: [...conversation, { role: "assistant", content: data.reply, swap: data.swap }] });
      setStatus("idle");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    } catch (err) {
      setStatus(err instanceof ApiError && err.code === "limit_reached" ? "limit" : "error");
    }
  }

  function handleSend(text: string) {
    const content = text.trim();
    if (!content || status === "sending" || status === "limit") return;
    const conversation: CookMessage[] = [...messages, { role: "user", content }];
    updateCook({ messages: conversation });
    setDraft("");
    send(conversation);
  }

  function acceptSwap(index: number) {
    const message = messages[index];
    if (!message?.swap) return;
    applySwap(message.swap);
    updateCook({ messages: messages.map((m, i) => (i === index ? { ...m, swapApplied: true } : m)) });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  const canSend = draft.trim().length > 0 && status !== "sending" && status !== "limit";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Ask about step {stepIndex + 1}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <X size={22} color={colors.neutral[700]} />
            </Pressable>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.messagesArea}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
          >
            {messages.length === 0 && (
              <View>
                <Text style={styles.empty}>Ask anything about this recipe while you cook.</Text>
                <View style={styles.starters}>
                  {QUICK_QUESTIONS.map((q) => (
                    <Pressable key={q} onPress={() => handleSend(q)} style={styles.starter}>
                      <Text style={styles.quickText}>{q}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <View key={i} style={styles.userBubble}>
                  <Text style={styles.userText}>{m.content}</Text>
                </View>
              ) : (
                <View key={i} style={styles.reply}>
                  <View style={styles.grovr}>
                    <View style={styles.grovrIcon}>
                      <Leaf size={11} color={colors.bg} />
                    </View>
                    <Text style={styles.grovrName}>Grovr</Text>
                  </View>
                  <Text style={styles.replyText}>{m.content}</Text>
                  {m.swap && (
                    <View style={styles.swapCard}>
                      <Text style={styles.swapText}>
                        <Text style={styles.swapStrike}>{m.swap.from}</Text>
                        {"  →  "}
                        {m.swap.replacements.map((r) => `${r.quantity} ${r.unit} ${r.name}`).join(" + ")}
                      </Text>
                      {m.swapApplied ? (
                        <View style={styles.swapDone}>
                          <Check size={14} color={colors.cta.DEFAULT} />
                          <Text style={styles.swapDoneText}>Swapped for this cook</Text>
                        </View>
                      ) : (
                        <Pressable onPress={() => acceptSwap(i)} style={styles.swapButton}>
                          <Text style={styles.swapButtonText}>Use this</Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              )
            )}
            {status === "sending" && (
              <View style={styles.reply}>
                <TypingIndicator lines={THINKING_LINES} />
              </View>
            )}
            {status === "error" && (
              <View style={styles.reply}>
                <Text style={styles.replyText}>That didn't go through.</Text>
                <Pressable onPress={() => send(messages)} hitSlop={8}>
                  <Text style={styles.retry}>Try again</Text>
                </Pressable>
              </View>
            )}
            {status === "limit" && (
              <Text style={styles.replyText}>
                That's all the cooking questions for today. Your steps are all still here.
              </Text>
            )}
          </ScrollView>

          {/* Compact one-tap questions once a conversation has started */}
          {messages.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickRow}
              contentContainerStyle={styles.quick}
              keyboardShouldPersistTaps="handled"
            >
              {QUICK_QUESTIONS.map((q) => (
                <Pressable key={q} onPress={() => handleSend(q)} style={styles.quickChip}>
                  <Text style={styles.quickText}>{q}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <View style={styles.inputRow}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask about this step..."
              placeholderTextColor={colors.neutral[500]}
              style={styles.input}
              multiline
              maxLength={500}
              editable={status !== "limit"}
              onSubmitEditing={() => handleSend(draft)}
              submitBehavior="submit"
              returnKeyType="send"
            />
            <Pressable
              onPress={() => handleSend(draft)}
              disabled={!canSend}
              style={[styles.send, !canSend && { opacity: 0.4 }]}
              accessibilityLabel="Send"
            >
              <ArrowUp size={20} color={colors.bg} strokeWidth={2.5} />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    height: "78%",
    backgroundColor: colors.bg,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    paddingHorizontal: layout.screenGutter,
    paddingTop: 18,
    paddingBottom: 30,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  title: { ...typ.h4, color: colors.text },
  // The message area takes the free space, so the button row below stays one line tall
  messagesArea: { flex: 1 },
  messages: { paddingVertical: 8 },
  empty: { ...typ.bodySm, color: colors.neutral[600] },
  starters: { marginTop: 16, gap: 10, alignItems: "flex-start" },
  starter: {
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 9,
    paddingHorizontal: 15,
    backgroundColor: colors.cta[100],
  },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "82%",
    backgroundColor: colors.cta.DEFAULT,
    borderRadius: 18,
    borderBottomRightRadius: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  userText: { ...typ.bodySm, color: colors.bg },
  reply: { marginBottom: 16 },
  grovr: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  grovrIcon: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  grovrName: { fontFamily: fonts.bodySemiBold, fontSize: 12, color: colors.neutral[700] },
  replyText: { ...typ.body, color: colors.text },
  retry: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.cta.DEFAULT, marginTop: 6 },
  swapCard: {
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.md,
    padding: 12,
    gap: 10,
    backgroundColor: colors.cta[100],
  },
  swapText: { ...typ.bodySm, color: colors.text },
  swapStrike: { textDecorationLine: "line-through", color: colors.neutral[600] },
  swapButton: {
    alignSelf: "flex-start",
    backgroundColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 7,
    paddingHorizontal: 16,
  },
  swapButtonText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.bg },
  swapDone: { flexDirection: "row", alignItems: "center", gap: 6 },
  swapDoneText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.cta.DEFAULT },
  quickRow: { flexGrow: 0 },
  quick: { gap: 8, paddingVertical: 8, alignItems: "center" },
  quickChip: {
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  quickText: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.cta.DEFAULT },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 110,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: 23,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.text,
  },
  send: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
});
