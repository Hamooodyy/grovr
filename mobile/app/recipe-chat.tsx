import { useAuth, useUser } from "@clerk/expo";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from "react-native-reanimated";
import { RotateCcw } from "lucide-react-native";
import {
  ApiError,
  getChatQuota,
  getPantryItems,
  sendRecipeChat,
  type ChatRecipe,
  type ChatTurn,
  type PantryItemResponse,
} from "../lib/api";
import { layout, role, space, text } from "../lib/theme";
import { TypingIndicator } from "../components/chat/TypingIndicator";
import { RevealText } from "../components/chat/RevealText";
import { ChatRecipeCard } from "../components/chat/ChatRecipeCard";
import { GrovrAvatar } from "../components/GrovrAvatar";
import { BackButton } from "../components/BackButton";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { GrovrLogo } from "../components/GrovrLogo";
import { LOGO_SIZE } from "../components/LogoScreen";
import { ChatInput, ChatTiles, OpeningBubble, UserBubble, type TileItem } from "../components/chat/ChatParts";
import { usePreview } from "../lib/dev-preview";

/**
 * Recipe chat ("Ask Grovr"): the user asks in plain language and gets a
 * short reply plus up to 3 recipe cards, then refines with follow-ups.
 * The conversation lives only on this screen; it starts fresh each time.
 */

// Sent as written, at once
const SUGGESTIONS = ["Under 20 minutes", "Surprise me", "Dinner for a crowd"];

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

/** Food to use up, soonest first, as tiles: "Spinach" over "Today" */
function expiringTiles(pantry: PantryItemResponse[]): TileItem[] {
  const days = (p: PantryItemResponse) =>
    p.estimatedExpiry ? Math.round((new Date(p.estimatedExpiry).getTime() - Date.now()) / 86400000) : null;
  return pantry
    .filter((p) => p.status === "urgent" || p.status === "use_soon")
    .sort((a, b) => (days(a) ?? (a.status === "urgent" ? 0 : 99)) - (days(b) ?? (b.status === "urgent" ? 0 : 99)))
    .slice(0, 4)
    .map((p) => {
      const d = days(p);
      return {
        key: String(p.id),
        name: p.name.charAt(0).toUpperCase() + p.name.slice(1),
        detail: d === null ? (p.status === "urgent" ? "Use today" : "Use soon") : d <= 0 ? "Today" : `${d} day${d === 1 ? "" : "s"}`,
      };
    });
}

/** "Use spinach and chicken thighs" */
function useMessage(names: string[]): string {
  if (names.length === 0) return "";
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  return `Use ${list}`;
}

// Development previews only
const SAMPLE_REPLY: ChatTurn[] = [
  { role: "user", content: "Something with spinach" },
  {
    role: "assistant",
    content: "Three ways to use it tonight. The omelette is quickest, and you have everything for it.",
    recipes: [
      ["Spinach and feta omelette", "15 min", 1, 6, 6],
      ["Lemon chicken with wilted spinach", "35 min", 2, 9, 7],
      ["Spinach and white bean soup", "25 min", 4, 8, 6],
    ].map(([title, cookTime, servings, total, have]) => ({
      title: title as string,
      description: "",
      cookTime: cookTime as string,
      difficulty: "Easy",
      servings: servings as number,
      ingredients: Array.from({ length: total as number }, (_, i) => ({
        name: `Ingredient ${i + 1}`,
        quantity: "1",
        unit: "ct",
        inPantry: i < (have as number),
      })),
    })),
  },
];

export default function RecipeChatScreen() {
  const reduced = useReducedMotion();

  // The opening logo hides while the keyboard is up (see the opening screen below)
  // Starts from the keyboard's current state, in case it's already up when the screen opens
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  // Set when the logo first hides, so it comes back full instead of replaying its fill
  const logoPlayed = useRef(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => {
      logoPlayed.current = true;
      setKeyboardOpen(true);
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const fadeIn = reduced ? undefined : FadeIn.duration(200);
  const router = useRouter();
  const { getToken } = useAuth();
  const { user } = useUser();
  const preview = usePreview();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  // The message box: typing takes over from the tiles
  // Opened from the daily notification: its question is typed in, ready to send (never sent for them)
  const { ask } = useLocalSearchParams<{ ask?: string }>();
  const [typed, setTyped] = useState<string | null>(typeof ask === "string" && ask.trim() ? ask.slice(0, 200) : null);
  const [picked, setPicked] = useState<string[]>([]);
  const [status, setStatus] = useState<Status>("idle");

  // Development previews: a reply with recipes, or the daily limit
  useEffect(() => {
    if (preview === "reply") {
      setTurns(SAMPLE_REPLY);
      setStatus("idle");
    } else if (preview === "limit") {
      setTurns([{ role: "user", content: "Dinner for a crowd" }]);
      setStatus("limit");
    }
  }, [preview]);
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
        if (quota.remaining === 0 && !preview) setStatus("limit");
        setPantry(pantryData.items);
      } catch {
        /* the chat still works without these; the server enforces the limit */
      } finally {
        setPantryLoaded(true);
      }
    })();
    return () => hapticTimers.current.forEach(clearTimeout);
  }, []);

  const tiles = useMemo(() => expiringTiles(pantry), [pantry]);
  const firstName = user?.firstName ?? "";
  const hi = firstName ? `Hi ${firstName}. ` : "";
  const greeting =
    tiles.length > 0 ? `${hi}You've got some food to use up. What should we cook with?` : `${hi}What are you in the mood for?`;
  const draft =
    typed ??
    useMessage(
      tiles
        .filter((t) => picked.includes(t.key))
        .map((t) => (t.name === t.name.toLowerCase() ? t.name : t.name.charAt(0).toLowerCase() + t.name.slice(1)))
    );

  function setDraft(value: string) {
    setTyped(value);
  }

  function toggleTile(key: string) {
    setTyped(null);
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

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
    setTyped(null);
    setPicked([]);
    send(conversation);
  }

  function handleNewChat() {
    hapticTimers.current.forEach(clearTimeout);
    setTurns([]);
    setTyped(null);
    setPicked([]);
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

  const opening = turns.length === 0;

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.topBar}>
        <BackButton onPress={() => router.back()} />
        {!opening && (
          <Button
            title="New chat"
            variant="secondary"
            compact
            icon={<RotateCcw size={16} strokeWidth={1.8} color={role.ink} />}
            onPress={handleNewChat}
          />
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scroll, opening && styles.openingScroll]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {opening ? (
          pantryLoaded && (
            <View style={styles.opening}>
              {/* The full logo at 112, its shelves filling once. Hidden while typing so the
                  greeting isn't pushed under the suggestions; it comes back already full. */}
              {!keyboardOpen && (
                <Animated.View
                  style={styles.logo}
                  entering={reduced ? undefined : FadeIn.duration(200)}
                  exiting={reduced ? undefined : FadeOut.duration(150)}
                >
                  <GrovrLogo size={LOGO_SIZE} animate={logoPlayed.current ? "none" : "once"} />
                </Animated.View>
              )}
              <Animated.View style={styles.opening} layout={reduced ? undefined : LinearTransition.duration(250)}>
                <OpeningBubble message={greeting} />
                <ChatTiles items={tiles} picked={picked} onToggle={toggleTile} />
              </Animated.View>
            </View>
          )
        ) : (
          turns.map((turn, i) =>
            turn.role === "user" ? (
              <Animated.View
                key={i}
                entering={fadeIn}
                onLayout={(e) => (turnY.current[i] = e.nativeEvent.layout.y)}
              >
                <UserBubble>{turn.content}</UserBubble>
              </Animated.View>
            ) : (
              <View key={i} style={styles.reply} onLayout={i === newestReply ? onReplyLayout : undefined}>
                <GrovrAvatar />
                {turn.content ? (
                  <RevealText
                    text={turn.content}
                    style={{ ...text.body, color: role.ink }}
                    animate={i === newestReply}
                    onDone={() => onReplyRevealed(turn.recipes?.length ?? 0)}
                  />
                ) : null}
                {(turn.recipes?.length ?? 0) > 0 && (
                  <View style={styles.recipes}>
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
                )}
              </View>
            )
          )
        )}

        {status === "sending" && (
          <Animated.View entering={fadeIn} style={styles.reply}>
            <GrovrAvatar />
            <TypingIndicator />
          </Animated.View>
        )}
        {status === "error" && (
          <Animated.View entering={fadeIn} style={styles.reply}>
            <GrovrAvatar />
            <Text style={[text.body, { color: role.ink }]}>That didn't go through.</Text>
            <Button title="Try again" variant="secondary" compact onPress={() => send(turns)} style={styles.retry} />
          </Animated.View>
        )}
        {status === "limit" && (
          <Animated.View entering={fadeIn} style={styles.reply}>
            <GrovrAvatar />
            <Text style={[text.body, { color: role.ink }]}>
              That's all the recipe chat for today. Come back tomorrow and we'll pick up from there.
            </Text>
          </Animated.View>
        )}
      </ScrollView>

      <View style={[styles.footer, showFollowUps && styles.footerRule]}>
        {/* Hidden while typing: they've chosen to write their own, and the greeting
            and kitchen tiles need the room above the keyboard */}
        {opening && status !== "limit" && !keyboardOpen && (
          <Animated.View
            style={styles.suggestions}
            entering={reduced ? undefined : FadeIn.duration(200)}
            exiting={reduced ? undefined : FadeOut.duration(150)}
          >
            {SUGGESTIONS.map((s) => (
              <Button key={s} title={s} variant="secondary" compact onPress={() => handleSend(s)} />
            ))}
          </Animated.View>
        )}
        {showFollowUps && (
          <Animated.View entering={reduced ? undefined : FadeIn.delay(400).duration(250)} style={styles.followUpsWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.followUps}
              keyboardShouldPersistTaps="handled"
            >
              {FOLLOW_UPS.map((f) => (
                <Chip key={f.label} label={f.label} onPress={() => handleSend(f.message)} />
              ))}
            </ScrollView>
          </Animated.View>
        )}
        {remaining !== null && remaining > 0 && remaining <= LOW_REMAINING && (
          <Text style={[text.small, styles.center, { color: role.muted }]}>
            {remaining} message{remaining === 1 ? "" : "s"} left today
          </Text>
        )}
        <ChatInput
          value={draft}
          onChangeText={setDraft}
          onSend={() => handleSend(draft)}
          placeholder={status === "limit" ? "Come back tomorrow" : "Ask Grovr"}
          editable={status !== "limit"}
          canSend={canSend}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  center: { textAlign: "center" },
  topBar: {
    paddingTop: layout.screenTop - space[2],
    paddingHorizontal: layout.screenGutter,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  // 16 under the top bar, then the 20 between messages
  scroll: { paddingHorizontal: layout.screenGutter, paddingTop: space[4] + 20, paddingBottom: space[6], gap: 20, flexGrow: 1 },
  openingScroll: { paddingTop: space[4] },
  opening: { gap: space[3] },
  // 176 from the top of the screen, as on every logo screen
  logo: { alignItems: "center", marginTop: 60, marginBottom: space[3] },
  reply: { gap: space[2] },
  recipes: { borderTopWidth: 1, borderTopColor: role.line, marginTop: space[2] },
  retry: { alignSelf: "flex-start" },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: space[3] },
  footerRule: { borderTopWidth: 1, borderTopColor: role.line },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: space[2], marginBottom: space[1] },
  followUpsWrap: { marginRight: -layout.screenGutter },
  followUps: { gap: space[2], paddingRight: layout.screenGutter },
});
