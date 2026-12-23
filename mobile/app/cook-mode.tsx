import { useAuth } from "@clerk/expo";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useReducedMotion } from "react-native-reanimated";
import { useKeepAwake } from "expo-keep-awake";
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Check, Meh, MessageCircle, Minus, Plus, ThumbsDown, ThumbsUp, Timer, X, type LucideIcon } from "lucide-react-native";
import {
  ApiError,
  addPantryItemsBulk,
  deductPantryItems,
  getRecipeSteps,
  deleteSavedRecipe,
  getPantryItems,
  markRecipeCooked,
  saveRecipe,
  submitRecipeFeedback,
  type PantryItemResponse,
  type RecipeIngredient,
} from "../lib/api";
import { endCook, getCookSession, startCook, startTimer, updateCook, useCookSession } from "../lib/cook-session";
import { findStepTimers, ingredientsForStep, parseQuantity, scaleQuantity } from "../lib/cook-utils";
import { findPantryMatch, getIngredientStatus } from "../lib/ingredients";
import { layout, radii, role, space, text } from "../lib/theme";
import { Button } from "../components/Button";
import { CookDone } from "../components/CookDone";
import { Mark } from "../components/Mark";
import { Segments } from "../components/Segments";
import { DOT } from "../components/RecipeCard";
import { SAMPLE_RECIPE, usePreview } from "../lib/dev-preview";
import { TimerStrip } from "../components/cook/TimerStrip";
import { CookAskSheet } from "../components/cook/CookAskSheet";
import { DislikeReasonSheet } from "../components/DislikeReasonSheet";
import { BoughtSheet } from "../components/cook/BoughtSheet";

/**
 * Cook mode: full-screen, step-by-step cooking for one recipe.
 * Prep (servings + gather ingredients) → steps (timers, per-step ingredients,
 * cooking chat) → finish (rate it; the kitchen is updated with what was used).
 * Leaving keeps the session so the "Continue cooking" bar can bring you back.
 */

type Rating = "like" | "dislike" | "neutral";

const RATINGS: Array<{ rating: Rating; Icon: LucideIcon; label: string }> = [
  { rating: "dislike", Icon: ThumbsDown, label: "Not for me" },
  { rating: "like", Icon: Meh, label: "It was okay" },
  { rating: "like", Icon: ThumbsUp, label: "Loved it" },
];

/** Top of every Cook mode screen: close circle, recipe name, where you are, and a segment per step. */
function CookHeader({
  onClose,
  title,
  where,
  done,
  total,
  night,
}: {
  onClose: () => void;
  title?: string;
  where: string;
  done: number;
  total: number;
  night: boolean;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Leave Cook mode"
          style={({ pressed }) => [styles.closeCircle, night ? styles.closeNight : styles.closeDay, pressed && { transform: [{ translateY: 2 }] }]}
        >
          <X size={22} strokeWidth={1.6} color={night ? role.page : role.ink} />
        </Pressable>
        <Text style={[text.smallMedium, styles.headerTitle, { color: night ? role.page : role.ink }]} numberOfLines={1}>
          {title ?? ""}
        </Text>
        <Text style={[text.small, { color: night ? role.mist : role.muted, fontVariant: ["tabular-nums"] }]}>{where}</Text>
      </View>
      <Segments done={done} total={total} onNight={night} />
    </View>
  );
}

export default function CookModeScreen() {
  useKeepAwake(); // the screen stays on while cooking

  const router = useRouter();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const session = useCookSession();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<string>>(null);
  const reduced = useReducedMotion();

  const [pantry, setPantry] = useState<PantryItemResponse[]>([]);
  const [pantryLoaded, setPantryLoaded] = useState(false);
  const [boughtOpen, setBoughtOpen] = useState(false);
  const [addingBought, setAddingBought] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [dislikeOpen, setDislikeOpen] = useState(false);
  const [saveVersion, setSaveVersion] = useState(true);
  const [saving, setSaving] = useState<string | null>(null); // label of the rating being saved
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const preview = usePreview();

  // Development previews: each Cook mode state with the sample recipe
  useEffect(() => {
    if (!preview) return;
    if (getCookSession()?.original.title !== SAMPLE_RECIPE.title) startCook(SAMPLE_RECIPE);
    const steps = preview === "step" || preview === "timer" || preview === "ask" || preview === "askreply";
    updateCook({
      phase: preview === "finish" || preview === "dislike" ? "finish" : steps ? "steps" : "prep",
      step: 3,
      timers: [],
      messages:
        preview === "askreply"
          ? [
              { role: "user", content: "I'm missing chicken stock" },
              {
                role: "assistant",
                content: "Water with a little soy sauce will carry the pan sauce. Taste before you salt.",
                swap: {
                  from: "Chicken stock",
                  replacements: [
                    { name: "water", quantity: "1", unit: "cup" },
                    { name: "soy sauce", quantity: "1", unit: "tsp" },
                  ],
                },
              },
            ]
          : [],
      swaps: preview === "finish" || preview === "dislike" ? [{ from: "Chicken stock", replacements: [] }] : [],
    });
    if (steps) startTimer("Step 1", 402);
    if (preview === "timer") {
      updateCook((s) => ({ timers: s.timers.map((t) => ({ ...t, endsAt: Date.now(), done: true })) }));
    }
    setBoughtOpen(preview === "bought");
    setAskOpen(preview === "ask" || preview === "askreply");
    setDislikeOpen(preview === "dislike");
    setDoneMessage(preview === "done" ? "Kitchen updated. Enjoy your meal." : null);
  }, [preview]);

  useEffect(() => {
    (async () => {
      try {
        const token = await getTokenRef.current();
        if (!token) return;
        setPantry((await getPantryItems(token)).items);
        setPantryLoaded(true);
      } catch {
        /* the "have it" checks and the "did you buy these?" prompt just won't show */
      }
    })();
  }, []);

  // Recipes from Home and For you arrive without steps; write them now, while they look over the ingredients
  const [stepsFailed, setStepsFailed] = useState<string | null>(null);
  const [stepsAttempt, setStepsAttempt] = useState(0);
  const cookingTitle = session?.original.title;
  const needsSteps = !!session && (session.original.instructions?.length ?? 0) === 0 && !preview;
  useEffect(() => {
    const current = getCookSession();
    if (!needsSteps || !current) return;
    let cancelled = false;
    setStepsFailed(null);
    (async () => {
      try {
        const token = await getTokenRef.current();
        if (!token) throw new Error("Not signed in");
        const data = await getRecipeSteps(token, current.original);
        // Only if they're still cooking the same recipe
        if (!cancelled && getCookSession()?.original.title === current.original.title) {
          updateCook((s) => ({ original: { ...s.original, instructions: data.instructions } }));
        }
      } catch (err) {
        if (cancelled) return;
        setStepsFailed(
          err instanceof ApiError && err.code === "limit_reached" && err.serverMessage
            ? err.serverMessage
            : "Couldn't load the steps."
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [needsSteps, cookingTitle, stepsAttempt]);

  const factor = session ? session.servings / (session.original.servings || session.servings) : 1;
  const scaled: RecipeIngredient[] = useMemo(
    () =>
      session ? session.ingredients.map((i) => ({ ...i, quantity: scaleQuantity(String(i.quantity), factor) })) : [],
    [session, factor]
  );

  // Ingredients not in the kitchen (or not enough), at the chosen servings
  const needToBuy = useMemo(
    () =>
      preview
        ? scaled.filter((ing) => !ing.inPantry)
        : pantryLoaded
        ? scaled.filter((ing) => {
            const { status } = getIngredientStatus(ing, pantry);
            return status === "missing" || status === "not_enough";
          })
        : [],
    [scaled, pantry, pantryLoaded, preview]
  );

  if (doneMessage) {
    // Logo fills, slides aside, the check draws itself, then Home
    return (
      <CookDone
        message={doneMessage}
        onFinished={() => {
          router.replace("/(tabs)");
          endCook();
        }}
      />
    );
  }

  if (!session) {
    return (
      <View style={[styles.container, styles.nothing]}>
        <Text style={[text.heading, { color: role.ink }]}>Nothing's cooking right now.</Text>
        <Text style={[text.body, { color: role.muted }]}>Pick a recipe and tap Let's cook to start.</Text>
        <Button title="Back" onPress={() => router.back()} style={styles.nothingButton} />
      </View>
    );
  }

  const { original, phase, step, timers, swaps, messages } = session;
  const steps = original.instructions;
  const progress = phase === "prep" ? 0 : phase === "finish" ? 1 : (step + 1) / steps.length;

  function goToStep(index: number) {
    const target = Math.max(0, Math.min(steps.length - 1, index));
    listRef.current?.scrollToIndex({ index: target, animated: !reduced });
    updateCook({ step: target });
    Haptics.selectionAsync();
  }

  async function complete(rating: Rating, label: string, reason?: string) {
    if (!session) return;
    setSaving(label);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const title = original.title;
      const tasks: Promise<unknown>[] = [deductPantryItems(token, scaled)];
      if (rating === "dislike") {
        tasks.push(submitRecipeFeedback(token, title, "dislike", reason, "set"));
        if (session.savedId) tasks.push(deleteSavedRecipe(token, session.savedId));
      } else {
        tasks.push(submitRecipeFeedback(token, title, rating, undefined, "set"));
        if (saveVersion && swaps.length > 0) {
          tasks.push(
            saveRecipe(
              token,
              { ...original, title: `${title} (my version)`, servings: session.servings, ingredients: scaled },
              { cooked: true }
            )
          );
        } else {
          tasks.push(
            session.savedId ? markRecipeCooked(token, session.savedId) : saveRecipe(token, original, { cooked: true })
          );
        }
      }
      await Promise.all(tasks);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDoneMessage(
        rating === "dislike" ? "Thanks. We'll steer away from recipes like this." : "Kitchen updated. Enjoy your meal."
      );
    } catch {
      setSaving(null);
      Alert.alert("Couldn't save", "Your kitchen wasn't updated. Please try again.");
    }
  }

  function beginSteps() {
    setBoughtOpen(false);
    updateCook({ phase: "steps", step: 0 });
  }

  function handleStart() {
    if (needToBuy.length > 0) setBoughtOpen(true);
    else beginSteps();
  }

  /** Adds what they bought to the kitchen, then starts cooking. */
  async function addBoughtAndStart(bought: RecipeIngredient[]) {
    setAddingBought(true);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      await addPantryItemsBulk(
        token,
        bought.map((i) => ({ name: i.name, quantity: parseQuantity(String(i.quantity)) ?? 1, unit: i.unit || "ct" }))
      );
      setPantry((await getPantryItems(token)).items);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      beginSteps();
    } catch {
      Alert.alert("Couldn't add them", "Your kitchen wasn't updated. You can still start cooking.", [
        { text: "Cancel", style: "cancel" },
        { text: "Start anyway", onPress: beginSteps },
      ]);
    } finally {
      setAddingBought(false);
    }
  }

  function handleClose() {
    // Keeps the session; the "Continue cooking" bar brings them back
    router.back();
  }

  const total = steps.length;
  const header = (night: boolean) => (
    <CookHeader
      onClose={handleClose}
      title={phase === "prep" ? undefined : original.title}
      where={phase === "steps" ? `${step + 1} of ${total}` : phase === "prep" ? "Prep" : "Done"}
      done={phase === "prep" ? 0 : phase === "finish" ? total : step + 1}
      total={total}
      night={night}
    />
  );

  // ── Prep: on the page ──
  if (phase === "prep") {
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
        {header(false)}
        <ScrollView contentContainerStyle={styles.prepScroll}>
          <Text style={[text.display, { color: role.ink }]} accessibilityRole="header">
            {original.title}
          </Text>
          <Text style={[text.small, styles.prepFacts]}>{[original.cookTime, original.difficulty].join(DOT)}</Text>

          <View style={styles.servings}>
            <Text style={[text.label, styles.flex]}>Servings</Text>
            <Pressable
              onPress={() => updateCook({ servings: Math.max(1, session.servings - 1) })}
              style={({ pressed }) => [styles.stepperButton, pressed && { transform: [{ translateY: 2 }] }]}
              accessibilityRole="button"
              accessibilityLabel="Fewer servings"
            >
              <Minus size={22} strokeWidth={1.6} color={role.ink} />
            </Pressable>
            <Text style={[text.heading, styles.servingsValue]} accessibilityLabel={`${session.servings} servings`}>
              {session.servings}
            </Text>
            <Pressable
              onPress={() => updateCook({ servings: Math.min(20, session.servings + 1) })}
              style={({ pressed }) => [styles.stepperButton, pressed && { transform: [{ translateY: 2 }] }]}
              accessibilityRole="button"
              accessibilityLabel="More servings"
            >
              <Plus size={22} strokeWidth={1.6} color={role.ink} />
            </Pressable>
          </View>

          <Text style={[text.heading, styles.gatherTitle]}>Gather these</Text>
          <View style={styles.list}>
            {scaled.map((ing, i) => {
              const have = preview ? ing.inPantry : !!findPantryMatch(ing.name, pantry);
              return (
                <View key={`${ing.name}-${i}`} style={styles.ingredient}>
                  <Text style={[text.small, styles.amount]}>
                    {ing.quantity} {ing.unit}
                  </Text>
                  <Text style={[text.label, styles.flex]}>{ing.name.charAt(0).toUpperCase() + ing.name.slice(1)}</Text>
                  {have ? (
                    <Check size={18} strokeWidth={2} color={role.sage} accessibilityLabel="In your kitchen" />
                  ) : (
                    <Text style={[text.smallStrong, { color: role.clay }]}>Buy</Text>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
        <View style={[styles.footer, styles.footerRule]}>
          {needsSteps && stepsFailed ? (
            <>
              <Text style={[text.small, styles.stepsNote]}>{stepsFailed}</Text>
              <Button title="Try again" onPress={() => setStepsAttempt((n) => n + 1)} />
            </>
          ) : needsSteps ? (
            <Button title="Writing the steps..." onPress={() => {}} disabled />
          ) : (
            <Button title="Start cooking" onPress={handleStart} />
          )}
        </View>
        <BoughtSheet
          visible={boughtOpen}
          items={needToBuy}
          busy={addingBought}
          onAddAndStart={addBoughtAndStart}
          onStartAnyway={beginSteps}
          onClose={() => setBoughtOpen(false)}
        />
      </View>
    );
  }

  // ── Steps: the lights go down ──
  if (phase === "steps") {
    return (
      <View style={[styles.container, styles.night]}>
        <StatusBar style="light" />
        {header(true)}
        {timers.length > 0 && (
          <View style={styles.timerArea}>
            <TimerStrip timers={timers} />
          </View>
        )}
        <FlatList
          ref={listRef}
          data={steps}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={step}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          keyExtractor={(_, i) => String(i)}
          onMomentumScrollEnd={(e) => {
            const index = Math.round(e.nativeEvent.contentOffset.x / width);
            if (index !== step) updateCook({ step: index });
          }}
          renderItem={({ item, index }) => {
            const stepIngredients = ingredientsForStep(item, scaled);
            const stepTimers = findStepTimers(item);
            return (
              <ScrollView style={{ width }} contentContainerStyle={styles.stepScroll}>
                <Text style={[text.step, { color: role.page }]} accessibilityLabel={`Step ${index + 1} of ${total}. ${item}`}>
                  {item}
                </Text>

                {stepTimers.length > 0 && (
                  <View style={styles.timerButtons}>
                    {stepTimers.map((t) => (
                      <Button
                        key={t.seconds}
                        title={`Start ${t.label} timer`}
                        variant="dark"
                        icon={<Timer size={20} strokeWidth={1.6} color={role.page} />}
                        onPress={() => startTimer(`Step ${index + 1}`, t.seconds)}
                        style={styles.timerButton}
                      />
                    ))}
                  </View>
                )}

                {stepIngredients.length > 0 && (
                  <View style={styles.forStep}>
                    <Text style={[text.smallStrong, styles.forStepTitle]}>For this step</Text>
                    {stepIngredients.map((ing, i) => (
                      <View key={`${ing.name}-${i}`} style={styles.forStepRow}>
                        <Text style={[text.body, styles.forStepAmount]}>
                          {ing.quantity} {ing.unit}
                        </Text>
                        <Text style={[text.body, styles.forStepName]}>
                          {ing.name.charAt(0).toUpperCase() + ing.name.slice(1)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </ScrollView>
            );
          }}
        />

        <View style={styles.footer}>
          <Pressable
            onPress={() => setAskOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.askBox, pressed && { backgroundColor: role.green }]}
          >
            <MessageCircle size={20} strokeWidth={1.6} color={role.mist} />
            <Text style={[text.body, { color: role.mist }]}>Ask about this step</Text>
          </Pressable>
          <View style={styles.navRow}>
            <Button
              title={step === 0 ? "Prep" : "Back"}
              variant="dark"
              onPress={() => (step === 0 ? updateCook({ phase: "prep" }) : goToStep(step - 1))}
              style={styles.navBack}
            />
            <Button
              title={step === total - 1 ? "Finish" : "Next"}
              variant="cream"
              onPress={() => (step === total - 1 ? updateCook({ phase: "finish" }) : goToStep(step + 1))}
              style={styles.navNext}
            />
          </View>
        </View>

        <CookAskSheet
          visible={askOpen}
          onClose={() => setAskOpen(false)}
          stepIndex={step}
          recipe={{ title: original.title, servings: session.servings, ingredients: scaled, instructions: steps }}
          messages={messages}
        />
      </View>
    );
  }

  // ── Finish: back on the page ──
  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      {header(false)}
      <ScrollView contentContainerStyle={styles.finishScroll}>
        <View style={styles.finishWords}>
          <Text style={[text.display, { color: role.ink }]} accessibilityRole="header">
            Nice work
          </Text>
          <Text style={[text.body, { color: role.muted }]}>How was it? We'll update your kitchen with what you used.</Text>
        </View>

        <View style={styles.ratings}>
          {RATINGS.map(({ rating, Icon, label }) => (
            <Pressable
              key={label}
              disabled={saving !== null}
              onPress={() => (rating === "dislike" ? setDislikeOpen(true) : complete(rating, label))}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [styles.rating, pressed && styles.ratingPressed]}
            >
              {({ pressed }) => (
                <>
                  {!pressed && <View style={styles.ratingLip} />}
                  {saving === label ? (
                    <ActivityIndicator color={role.green} />
                  ) : (
                    <Icon size={28} strokeWidth={1.6} color={role.green} />
                  )}
                  <Text style={[text.smallStrong, { color: role.ink }]}>{label}</Text>
                </>
              )}
            </Pressable>
          ))}
        </View>

        {swaps.length > 0 && (
          <Pressable
            onPress={() => setSaveVersion((v) => !v)}
            style={styles.version}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: saveVersion }}
          >
            <Mark on={saveVersion} />
            <Text style={[text.body, styles.flex, { color: role.ink }]}>Save my version (with your swaps) to the cookbook</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button title="Back to steps" variant="secondary" onPress={() => updateCook({ phase: "steps" })} />
        <Button
          title={saving === "Skip" ? "Saving..." : "Skip rating"}
          variant="quiet"
          disabled={saving !== null}
          onPress={() => complete("neutral", "Skip")}
        />
      </View>

      <DislikeReasonSheet
        recipeTitle={dislikeOpen ? original.title : null}
        ingredients={original.ingredients.map((i) => i.name)}
        onDone={(reason) => {
          setDislikeOpen(false);
          complete("dislike", "Not for me", reason);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  stepsNote: { color: role.clay, textAlign: "center", marginBottom: space[2] },
  night: { backgroundColor: role.night },
  flex: { flex: 1, color: role.ink },
  nothing: { justifyContent: "center", paddingHorizontal: layout.screenGutter, gap: space[2] },
  nothingButton: { marginTop: space[4] },
  header: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter, gap: space[2] },
  headerRow: { flexDirection: "row", alignItems: "center", gap: space[1], marginBottom: space[1] },
  headerTitle: { flex: 1, minWidth: 0, paddingLeft: space[1] },
  closeCircle: { width: 44, height: 44, borderRadius: radii.round, alignItems: "center", justifyContent: "center" },
  closeDay: { backgroundColor: role.sand },
  closeNight: { borderWidth: 1, borderColor: "rgba(245, 234, 216, 0.55)" },
  // Prep
  prepScroll: { paddingHorizontal: layout.screenGutter, paddingTop: space[8], paddingBottom: space[6] },
  prepFacts: { color: role.muted, marginTop: space[1] },
  servings: { flexDirection: "row", alignItems: "center", gap: space[4], marginTop: space[6] },
  stepperButton: {
    width: 44,
    height: 44,
    borderRadius: radii.round,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  servingsValue: { color: role.ink, minWidth: 24, textAlign: "center", fontVariant: ["tabular-nums"] },
  gatherTitle: { color: role.ink, marginTop: space[6], marginBottom: space[3] },
  list: { borderTopWidth: 1, borderTopColor: role.line },
  ingredient: {
    minHeight: 52,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  amount: { width: 72, color: role.muted, fontVariant: ["tabular-nums"] },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: space[3] },
  footerRule: { borderTopWidth: 1, borderTopColor: role.line },
  // Steps
  timerArea: { paddingHorizontal: layout.screenGutter, marginTop: 20 },
  stepScroll: { paddingHorizontal: layout.screenGutter, paddingTop: 28, paddingBottom: space[6] },
  timerButtons: { marginTop: space[6], gap: space[2], alignItems: "flex-start" },
  timerButton: { alignSelf: "flex-start" },
  forStep: { marginTop: space[8] },
  forStepTitle: { color: role.mist, paddingBottom: space[2] },
  forStepRow: { minHeight: 48, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: role.nightLine },
  forStepAmount: { width: 88, color: role.mist },
  forStepName: { flex: 1, color: role.page },
  askBox: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingHorizontal: space[4],
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: "rgba(245, 234, 216, 0.55)",
  },
  navRow: { flexDirection: "row", gap: space[2] },
  // Next is twice as wide as Back
  navBack: { flex: 1 },
  navNext: { flex: 2 },
  // Finish
  finishScroll: { paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  finishWords: { gap: space[2], marginTop: space[12], marginBottom: space[6] },
  ratings: { flexDirection: "row", gap: space[2] },
  rating: {
    flex: 1,
    height: 112,
    alignItems: "center",
    justifyContent: "center",
    gap: space[3],
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: role.outline,
    backgroundColor: role.paper,
    overflow: "hidden",
  },
  ratingPressed: { backgroundColor: role.sand, transform: [{ translateY: 2 }] },
  ratingLip: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: role.track },
  version: { flexDirection: "row", alignItems: "flex-start", gap: space[3], marginTop: space[6] },
});
