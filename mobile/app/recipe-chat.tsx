import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { ArrowUp, RotateCcw } from "lucide-react-native";
import {
  ApiError,
  getChatQuota,
  getPantryItems,
  sendRecipeChat,
  type ChatRecipe,
  type ChatTurn,
  type PantryItemResponse,
} from "../lib/api";
import { countKitchenMatches } from "../lib/ingredients";
import { colors, fonts, radii, type as typ, layout } from "../lib/theme";
import { Card } from "../components/Card";
import { Tag } from "../components/Tag";

/**
 * Recipe chat ("Ask for a recipe"): the user asks in plain language and gets a
 * short reply plus up to 3 recipe cards, then refines with follow-ups.
 * The conversation lives only on this screen; it starts fresh each time.
 */

const SUGGESTIONS = [
  "Use what's expiring",
  "Something under 20 minutes",
  "Surprise me with something new",
  "Dinner for a crowd",
];

// Show the daily allowance only when it's running low
const LOW_REMAINING = 5;

type Status = "idle" | "sending" | "error" | "limit";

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
  const scrollRef = useRef<ScrollView>(null);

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
      }
    })();
  }, []);

  // Keep the newest message in view
  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [turns, status]);

  async function send(conversation: ChatTurn[]) {
    setStatus("sending");
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const data = await sendRecipeChat(token, conversation);
      setTurns([...conversation, { role: "assistant", content: data.reply, recipes: data.recipes }]);
      setRemaining(data.remaining);
      setStatus("idle");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
    const conversation: ChatTurn[] = [...turns, { role: "user", content }];
    setTurns(conversation);
    setDraft("");
    send(conversation);
  }

  function handleNewChat() {
    setTurns([]);
    setDraft("");
    if (status !== "limit") setStatus("idle");
  }

  function openRecipe(recipe: ChatRecipe) {
    router.push({ pathname: "/recipe-detail", params: { recipe: JSON.stringify(recipe) } });
  }

  const canSend = draft.trim().length > 0 && status !== "sending" && status !== "limit";

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.topButton}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        {turns.length > 0 && (
          <Pressable onPress={handleNewChat} hitSlop={8} style={[styles.topButton, styles.newChat]}>
            <RotateCcw size={15} color={colors.cta.DEFAULT} />
            <Text style={styles.backText}>New chat</Text>
          </Pressable>
        )}
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {turns.length === 0 ? (
          <View>
            <Text style={styles.title}>What are you in the mood for?</Text>
            <Text style={styles.lead}>
              Ask for anything: an ingredient, a craving, a time limit. I know what's in your kitchen.
            </Text>
            <View style={styles.suggestions}>
              {SUGGESTIONS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => handleSend(s)}
                  disabled={status === "limit"}
                  style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.suggestionText}>{s}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          turns.map((turn, i) =>
            turn.role === "user" ? (
              <View key={i} style={[styles.bubble, styles.userBubble]}>
                <Text style={styles.userText}>{turn.content}</Text>
              </View>
            ) : (
              <View key={i}>
                {turn.content ? (
                  <View style={[styles.bubble, styles.aiBubble]}>
                    <Text style={styles.aiText}>{turn.content}</Text>
                  </View>
                ) : null}
                {turn.recipes?.map((recipe) => {
                  const { inKitchen, need } = countKitchenMatches(recipe.ingredients, pantry);
                  return (
                    <Pressable key={recipe.title} onPress={() => openRecipe(recipe)}>
                      <Card elevation="sm" style={styles.recipeCard}>
                        <Text style={styles.recipeTitle}>{recipe.title}</Text>
                        <Text style={styles.recipeMeta}>
                          {recipe.cookTime} · {recipe.difficulty} · {recipe.servings} servings
                        </Text>
                        <View style={styles.recipeTags}>
                          <Tag label={`${inKitchen} in your kitchen`} variant="accent2" />
                          <Tag
                            label={need > 0 ? `Need ${need} more` : "You have everything"}
                            variant={need > 0 ? "accent" : "accent2"}
                          />
                        </View>
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            )
          )
        )}

        {status === "sending" && (
          <View style={[styles.bubble, styles.aiBubble, styles.thinking]}>
            <ActivityIndicator size="small" color={colors.cta.DEFAULT} />
            <Text style={styles.aiText}>Thinking...</Text>
          </View>
        )}
        {status === "error" && (
          <View style={[styles.bubble, styles.aiBubble]}>
            <Text style={styles.aiText}>Something went wrong.</Text>
            <Pressable onPress={() => send(turns)} hitSlop={8}>
              <Text style={styles.retry}>Try again</Text>
            </Pressable>
          </View>
        )}
        {status === "limit" && (
          <View style={[styles.bubble, styles.aiBubble]}>
            <Text style={styles.aiText}>
              You've used today's recipe chat messages. You can chat again tomorrow.
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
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
  backText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.cta.DEFAULT,
  },
  scroll: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 8,
    paddingBottom: 16,
  },
  title: {
    ...typ.h2,
    color: colors.text,
    marginTop: 8,
  },
  lead: {
    ...typ.bodySm,
    color: colors.neutral[600],
    marginTop: 6,
  },
  suggestions: {
    marginTop: 24,
    gap: 10,
  },
  suggestion: {
    alignSelf: "flex-start",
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
  bubble: {
    maxWidth: "85%",
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: colors.cta.DEFAULT,
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: "flex-start",
    backgroundColor: colors.surface,
    borderBottomLeftRadius: 4,
  },
  thinking: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  userText: {
    ...typ.bodySm,
    color: colors.bg,
  },
  aiText: {
    ...typ.bodySm,
    color: colors.text,
  },
  retry: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    color: colors.cta.DEFAULT,
    marginTop: 6,
  },
  recipeCard: {
    marginBottom: 10,
  },
  recipeTitle: {
    ...typ.cardTitle,
    color: colors.text,
  },
  recipeMeta: {
    ...typ.secondary,
    color: colors.neutral[600],
    marginTop: 4,
  },
  recipeTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 8,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.bg,
    gap: 6,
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
