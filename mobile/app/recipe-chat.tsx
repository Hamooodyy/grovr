import { useAuth } from "@clerk/expo";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { ArrowUp, Leaf, RotateCcw } from "lucide-react-native";
import {
  ApiError,
  getChatQuota,
  getPantryItems,
  sendRecipeChat,
  type ChatRecipe,
  type ChatTurn,
  type PantryItemResponse,
} from "../lib/api";
import { colors, fonts, radii, type as typ, layout } from "../lib/theme";
import { TypingIndicator } from "../components/chat/TypingIndicator";
import { RevealText } from "../components/chat/RevealText";
import { ChatRecipeCard } from "../components/chat/ChatRecipeCard";

/**
 * Recipe chat ("Ask for a recipe"): the user asks in plain language and gets a
 * short reply plus up to 3 recipe cards, then refines with follow-ups.
 * The conversation lives only on this screen; it starts fresh each time.
 */

const GENERAL_SUGGESTIONS = [
  "Something under 20 minutes",
  "Surprise me with something new",
  "Dinner for a crowd",
];

// One-tap refinements shown above the text box after a reply with recipes
const FOLLOW_UPS: Array<{ label: string; message: string }> = [
  { label: "Quicker", message: "Something quicker" },
  { label: "Vegetarian", message: "Make it vegetarian" },
  { label: "Different cuisine", message: "Try a different cuisine" },
  { label: "Fewer ingredients", message: "Fewer ingredients, please" },
];

const LOW_REMAINING = 5; // show the daily allowance only when it's running low
const CARD_GAP_MS = 110; // cards arrive one after another

type Status = "idle" | "sending" | "error" | "limit";

/** Items to use up, most urgent first: "spinach", "chicken breast" */
function expiringNames(pantry: PantryItemResponse[]): string[] {
  return pantry
    .filter((p) => p.status === "urgent" || p.status === "use_soon")
    .sort((a, b) => (a.status === "urgent" ? 0 : 1) - (b.status === "urgent" ? 0 : 1))
    .map((p) => p.name);
}

export default function RecipeChatScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [pantry, setPantry] = useState<PantryItemResponse[]>([]);
  const [pantryLoaded, setPantryLoaded] = useState(false);
  // Index of the reply that just arrived: only it animates
  const [newestReply, setNewestReply] = useState(-1);

  const scrollRef = useRef<ScrollView>(null);
  const turnY = useRef<Record<number, number>>({}); // where each message sits, for scrolling
  const pendingAnchor = useRef<number | null>(null); // user message to bring to the top
  const hapticTimers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const token = await getTokenRef.current();
        if (!token) return;
        const [quota, pantryData] = await Promise.all([getChatQuota(token), getPantryItems(token)]);
        setRemaining(quota.remaining);
        if (quota.remaining === 0) setStatus("limit");
        setPantry(pantryData.items);
      } catch {
        /* the chat still works without these; the server enforces the limit */
      } finally {
        setPantryLoaded(true);
      }
    })();
    return () => hapticTimers.current.forEach(clearTimeout);
  }, []);

  const expiring = useMemo(() => expiringNames(pantry), [pantry]);
  const suggestions = useMemo(
    () => [expiring[0] ? `Something with ${expiring[0]}` : "Use what's expiring", ...GENERAL_SUGGESTIONS],
    [expiring]
  );
  const greeting =
    expiring.length >= 2
      ? `You've got ${expiring[0]} and ${expiring[1]} to use up.`
      : expiring.length === 1
      ? `You've got ${expiring[0]} to use up.`
      : "What are you in the mood for?";

  async function send(conversation: ChatTurn[]) {
    setStatus("sending");
    pendingAnchor.current = conversation.length - 1;
    // Show the user's message and the typing dots
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const data = await sendRecipeChat(token, conversation);
      const replyIndex = conversation.length;
      setTurns([...conversation, { role: "assistant", content: data.reply, recipes: data.recipes }]);
      setNewestReply(replyIndex);
      setRemaining(data.remaining);
      setStatus("idle");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    } catch (err) {
      if (err instanceof ApiError && err.code === "limit_reached") {
        setRemaining(0);
        setStatus("limit");
      } else {
        setStatus("error");
      }
    }
  }

  function handleSend(text: string) {
    const content = text.trim();
    if (!content || status === "sending" || status === "limit") return;
    Haptics.selectionAsync();
    const conversation: ChatTurn[] = [...turns, { role: "user", content }];
    setTurns(conversation);
    setDraft("");
    send(conversation);
  }

  function handleNewChat() {
    hapticTimers.current.forEach(clearTimeout);
    setTurns([]);
    setDraft("");
    setNewestReply(-1);
    turnY.current = {};
    if (status !== "limit") setStatus("idle");
  }

  /** After the newest reply's text finishes, give each arriving card a light tap. */
  function onReplyRevealed(recipeCount: number) {
    hapticTimers.current.forEach(clearTimeout);
    hapticTimers.current = Array.from({ length: recipeCount }, (_, i) =>
      setTimeout(() => Haptics.selectionAsync(), i * CARD_GAP_MS + 120)
    );
  }

  /** When the reply lays out, scroll so the question that prompted it sits at the top. */
  function onReplyLayout() {
    const anchor = pendingAnchor.current;
    if (anchor === null) return;
    pendingAnchor.current = null;
    const y = turnY.current[anchor];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  }

  function openRecipe(recipe: ChatRecipe) {
    router.push({ pathname: "/recipe-detail", params: { recipe: JSON.stringify(recipe) } });
  }

  const lastTurn = turns[turns.length - 1];
  const showFollowUps =
    status === "idle" && lastTurn?.role === "assistant" && (lastTurn.recipes?.length ?? 0) > 0;
  const canSend = draft.trim().length > 0 && status !== "sending" && status !== "limit";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.topButton}>
          <Text style={styles.linkText}>← Back</Text>
        </Pressable>
        {turns.length > 0 && (
          <Pressable onPress={handleNewChat} hitSlop={8} style={[styles.topButton, styles.newChat]}>
            <RotateCcw size={15} color={colors.cta.DEFAULT} />
            <Text style={styles.linkText}>New chat</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {turns.length === 0 ? (
          pantryLoaded && (
            <Animated.View entering={FadeIn.duration(300)}>
              <Text style={styles.title}>{greeting}</Text>
              <Text style={styles.lead}>
                {expiring.length > 0
                  ? "Want some ideas? Or ask for anything: a craving, a time limit, an ingredient."
                  : "Ask for anything: an ingredient, a craving, a time limit. I know what's in your kitchen."}
              </Text>
              <View style={styles.suggestions}>
                {suggestions.map((s, i) => (
                  <Animated.View key={s} entering={FadeInDown.delay(120 + i * 70).springify().damping(18)}>
                    <Pressable
                      onPress={() => handleSend(s)}
                      disabled={status === "limit"}
                      style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.7 }]}
                    >
                      <Text style={styles.suggestionText}>{s}</Text>
                    </Pressable>
                  </Animated.View>
                ))}
              </View>
            </Animated.View>
          )
        ) : (
          turns.map((turn, i) =>
            turn.role === "user" ? (
              <Animated.View
                key={i}
                entering={FadeInDown.springify().damping(16)}
                onLayout={(e) => (turnY.current[i] = e.nativeEvent.layout.y)}
                style={styles.userBubble}
              >
                <Text style={styles.userText}>{turn.content}</Text>
              </Animated.View>
            ) : (
              <View
                key={i}
                style={styles.reply}
                onLayout={i === newestReply ? onReplyLayout : undefined}
              >
                <GrovrLabel />
                {turn.content ? (
                  <RevealText
                    text={turn.content}
                    style={styles.replyText}
                    animate={i === newestReply}
                    onDone={() => onReplyRevealed(turn.recipes?.length ?? 0)}
                  />
                ) : null}
                <View style={styles.cards}>
                  {turn.recipes?.map((recipe, r) => (
                    <ChatRecipeCard
                      key={recipe.title}
                      recipe={recipe}
                      pantry={pantry}
                      animate={i === newestReply}
                      delay={500 + r * CARD_GAP_MS}
                      onPress={() => openRecipe(recipe)}
                    />
                  ))}
                </View>
              </View>
            )
          )
        )}

        {status === "sending" && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.reply}>
            <GrovrLabel />
            <TypingIndicator />
          </Animated.View>
        )}
        {status === "error" && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.reply}>
            <GrovrLabel />
            <Text style={styles.replyText}>That didn't go through.</Text>
            <Pressable onPress={() => send(turns)} hitSlop={8}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </Animated.View>
        )}
        {status === "limit" && (
          <Animated.View entering={FadeIn.duration(200)} style={styles.reply}>
            <GrovrLabel />
            <Text style={styles.replyText}>
              That's all the recipe chat for today. Come back tomorrow and we'll pick up from there.
            </Text>
          </Animated.View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {showFollowUps && (
          <Animated.View entering={FadeIn.delay(400).duration(250)}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.followUps}
              keyboardShouldPersistTaps="handled"
            >
              {FOLLOW_UPS.map((f) => (
                <Pressable
                  key={f.label}
                  onPress={() => handleSend(f.message)}
                  style={({ pressed }) => [styles.followUp, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.followUpText}>{f.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        )}
        {remaining !== null && remaining > 0 && remaining <= LOW_REMAINING && (
          <Text style={styles.footnote}>
            {remaining} message{remaining === 1 ? "" : "s"} left today
          </Text>
        )}
        <View style={styles.inputRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={status === "limit" ? "Come back tomorrow" : "Ask for a recipe..."}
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
            style={[styles.sendButton, !canSend && styles.sendDisabled]}
            accessibilityLabel="Send"
          >
            <ArrowUp size={20} color={colors.bg} strokeWidth={2.5} />
          </Pressable>
        </View>
        <Text style={styles.footnote}>AI can make mistakes. Check labels for allergies.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

function GrovrLabel() {
  return (
    <View style={styles.grovrLabel}>
      <View style={styles.grovrIcon}>
        <Leaf size={12} color={colors.bg} />
      </View>
      <Text style={styles.grovrName}>Grovr</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  topBar: {
    paddingTop: 60,
    paddingHorizontal: layout.screenGutter,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  topButton: {
    minHeight: 44,
    justifyContent: "center",
  },
  newChat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  linkText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.cta.DEFAULT,
  },
  scroll: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 8,
    paddingBottom: 24,
    flexGrow: 1,
  },
  title: {
    ...typ.h2,
    color: colors.text,
    marginTop: 8,
  },
  lead: {
    ...typ.bodySm,
    color: colors.neutral[600],
    marginTop: 8,
  },
  suggestions: {
    marginTop: 24,
    gap: 10,
    alignItems: "flex-start",
  },
  suggestion: {
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.cta[100],
  },
  suggestionText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.cta.DEFAULT,
  },
  userBubble: {
    alignSelf: "flex-end",
    maxWidth: "82%",
    backgroundColor: colors.cta.DEFAULT,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingVertical: 10,
    paddingHorizontal: 15,
    marginTop: 6,
    marginBottom: 18,
  },
  userText: {
    ...typ.bodySm,
    color: colors.bg,
  },
  reply: {
    marginBottom: 22,
  },
  grovrLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 8,
  },
  grovrIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  grovrName: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.neutral[700],
  },
  replyText: {
    ...typ.body,
    color: colors.text,
  },
  cards: {
    marginTop: 12,
  },
  retry: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    color: colors.cta.DEFAULT,
    marginTop: 8,
  },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 10,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
    gap: 8,
  },
  followUps: {
    gap: 8,
    paddingRight: 8,
  },
  followUp: {
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: colors.bg,
  },
  followUpText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    color: colors.cta.DEFAULT,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    maxHeight: 120,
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
  sendButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  sendDisabled: {
    opacity: 0.4,
  },
  footnote: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 18,
    color: colors.neutral[600],
    textAlign: "center",
  },
});
