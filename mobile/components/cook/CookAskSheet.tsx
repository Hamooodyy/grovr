import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, SlideInDown, useReducedMotion } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Check, X } from "lucide-react-native";
import { ApiError, askCookChat, type RecipeIngredient } from "../../lib/api";
import { applySwap, updateCook, type CookMessage } from "../../lib/cook-session";
import { layout, motion, radii, role, space, text } from "../../lib/theme";
import { ingredientsForStep } from "../../lib/cook-utils";
import { TypingIndicator } from "../chat/TypingIndicator";
import { GrovrAvatar } from "../GrovrAvatar";
import { Button } from "../Button";
import { GrovrLogo } from "../GrovrLogo";
import { LOGO_SIZE } from "../LogoScreen";
import { ChatInput, ChatTiles, OpeningBubble, UserBubble } from "../chat/ChatParts";

/** Bottom sheet for asking questions while cooking. Knows the recipe and the current step. */

const THINKING_LINES = ["Thinking...", "Checking the recipe..."];

// Sent at once
const QUICK_QUESTIONS = ["How do I know it's done?", "What should it look like?"];

/** "I'm missing chicken stock and lemons" */
function missingMessage(names: string[]): string {
  if (names.length === 0) return "";
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  return `I'm missing ${list}`;
}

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
  // The message box: typing takes over from the tiles
  const [typed, setTyped] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const reduced = useReducedMotion();

  // This step's ingredients, as tiles: tapping one asks for a swap
  const stepIngredients = ingredientsForStep(recipe.instructions[stepIndex] ?? "", recipe.ingredients);
  const tiles = stepIngredients.map((ing) => ({
    key: ing.name,
    name: ing.name.charAt(0).toUpperCase() + ing.name.slice(1),
    detail: `${ing.quantity} ${ing.unit}`.trim(),
    detailTone: "muted" as const,
  }));
  const draft = typed ?? missingMessage(stepIngredients.filter((i) => picked.includes(i.name)).map((i) => i.name.toLowerCase()));
  const setDraft = (value: string) => setTyped(value);

  // Each step starts with nothing picked
  useEffect(() => {
    setPicked([]);
    setTyped(null);
  }, [stepIndex]);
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
    setTyped(null);
    setPicked([]);
    send(conversation);
  }

  function acceptSwap(index: number) {
    const message = messages[index];
    if (!message?.swap) return;
    applySwap(message.swap);
    updateCook({ messages: messages.map((m, i) => (i === index ? { ...m, swapApplied: true } : m)) });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  /** "1 cup chicken stock": the swapped ingredient with its amount, when the recipe has it */
  function withAmount(name: string): string {
    const ing = recipe.ingredients.find((i) => i.name.toLowerCase() === name.toLowerCase());
    return ing ? `${ing.quantity} ${ing.unit} ${name.toLowerCase()}`.replace(/\s+/g, " ").trim() : name;
  }

  const canSend = draft.trim().length > 0 && status !== "sending" && status !== "limit";

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <Animated.View entering={reduced ? undefined : SlideInDown.duration(motion.enter)} style={styles.sheet}>
          <View style={styles.header}>
            <Text style={[text.heading, { color: role.ink }]} accessibilityRole="header">
              Ask about step {stepIndex + 1}
            </Text>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
              <X size={22} strokeWidth={1.6} color={role.ink} />
            </Pressable>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.messagesArea}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
          >
            {messages.length === 0 ? (
              <View style={styles.opening}>
                <View style={styles.logo}>
                  <GrovrLogo size={LOGO_SIZE} animate="once" />
                </View>
                <OpeningBubble
                  message={tiles.length > 0 ? "Missing anything for this step? Tap it and I'll find a swap." : "What can I help with?"}
                />
                <ChatTiles
                  items={tiles}
                  picked={picked}
                  onToggle={(key) => {
                    setTyped(null);
                    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
                  }}
                />
              </View>
            ) : (
              messages.map((m, i) =>
                m.role === "user" ? (
                  <UserBubble key={i}>{m.content}</UserBubble>
                ) : (
                  <Animated.View key={i} entering={FadeIn.duration(200)} style={styles.reply}>
                    <GrovrAvatar />
                    <Text style={[text.body, { color: role.ink }]}>{m.content}</Text>
                    {m.swap && (
                      <View style={styles.swap}>
                        <Text style={[text.small, styles.swapFrom]}>{withAmount(m.swap.from)}</Text>
                        <Text style={[text.label, { color: role.ink }]}>
                          {m.swap.replacements.map((r) => `${r.quantity} ${r.unit} ${r.name}`).join(" + ")}
                        </Text>
                        {m.swapApplied ? (
                          <View style={styles.swapped}>
                            <Check size={18} strokeWidth={2} color={role.green} />
                            <Text style={[text.smallStrong, { color: role.green }]}>Swapped for this cook</Text>
                          </View>
                        ) : (
                          <Button title="Use this" compact onPress={() => acceptSwap(i)} style={styles.useThis} />
                        )}
                      </View>
                    )}
                  </Animated.View>
                )
              )
            )}
            {status === "sending" && (
              <View style={styles.reply}>
                <GrovrAvatar />
                <TypingIndicator lines={THINKING_LINES} />
              </View>
            )}
            {status === "error" && (
              <View style={styles.reply}>
                <GrovrAvatar />
                <Text style={[text.body, { color: role.ink }]}>That didn't go through.</Text>
                <Button title="Try again" variant="secondary" compact onPress={() => send(messages)} style={styles.retry} />
              </View>
            )}
            {status === "limit" && (
              <View style={styles.reply}>
                <GrovrAvatar />
                <Text style={[text.body, { color: role.ink }]}>
                  That's all the cooking questions for today. Your steps are all still here.
                </Text>
              </View>
            )}
          </ScrollView>

          <View style={styles.bottom}>
            {status !== "limit" && (
              <View style={styles.quick}>
                {QUICK_QUESTIONS.map((q) => (
                  <Button key={q} title={q} variant="secondary" compact onPress={() => handleSend(q)} />
                ))}
              </View>
            )}
            <ChatInput
              value={draft}
              onChangeText={setDraft}
              onSend={() => handleSend(draft)}
              placeholder={status === "limit" ? "Come back tomorrow" : "Ask about this step"}
              editable={status !== "limit"}
              canSend={canSend}
            />
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: role.scrim },
  // Leaves the Cook mode header showing above it
  sheet: {
    marginTop: 104,
    flex: 1,
    backgroundColor: role.page,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: layout.screenGutter,
    paddingTop: space[3],
    paddingBottom: layout.footerBottom,
  },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  close: { width: 44, height: 44, borderRadius: radii.round, backgroundColor: role.sand, alignItems: "center", justifyContent: "center" },
  messagesArea: { flex: 1 },
  messages: { paddingTop: space[3], paddingBottom: space[4], gap: 20 },
  opening: { gap: space[3] },
  logo: { alignItems: "center", marginBottom: space[3] },
  reply: { gap: space[2] },
  swap: { marginTop: space[2], padding: space[4], borderRadius: radii.card, backgroundColor: role.sand, gap: space[2] },
  swapFrom: { color: role.muted, textDecorationLine: "line-through" },
  useThis: { marginTop: space[2] },
  swapped: { flexDirection: "row", alignItems: "center", gap: space[2], marginTop: space[2] },
  retry: { alignSelf: "flex-start" },
  bottom: { gap: space[3] },
  quick: { flexDirection: "row", flexWrap: "wrap", gap: space[2], marginBottom: space[1] },
});
