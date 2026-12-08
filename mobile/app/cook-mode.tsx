import { useAuth } from "@clerk/expo";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Check, Minus, Plus, Sparkles, Timer, X } from "lucide-react-native";
import {
  addPantryItemsBulk,
  deductPantryItems,
  deleteSavedRecipe,
  getPantryItems,
  markRecipeCooked,
  saveRecipe,
  submitRecipeFeedback,
  type PantryItemResponse,
  type RecipeIngredient,
} from "../lib/api";
import { endCook, startTimer, updateCook, useCookSession } from "../lib/cook-session";
import { findStepTimers, ingredientsForStep, parseQuantity, scaleQuantity } from "../lib/cook-utils";
import { findPantryMatch, getIngredientStatus } from "../lib/ingredients";
import { colors, fonts, radii, type as typ, layout } from "../lib/theme";
import { Button } from "../components/Button";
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

const RATINGS: Array<{ rating: Rating; emoji: string; label: string }> = [
  { rating: "dislike", emoji: "👎", label: "Not for me" },
  { rating: "like", emoji: "😐", label: "It was okay" },
  { rating: "like", emoji: "👍", label: "Loved it" },
];

export default function CookModeScreen() {
  useKeepAwake(); // the screen stays on while cooking

  const router = useRouter();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;
  const session = useCookSession();
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<string>>(null);

  const [pantry, setPantry] = useState<PantryItemResponse[]>([]);
  const [pantryLoaded, setPantryLoaded] = useState(false);
  const [boughtOpen, setBoughtOpen] = useState(false);
  const [addingBought, setAddingBought] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [dislikeOpen, setDislikeOpen] = useState(false);
  const [saveVersion, setSaveVersion] = useState(true);
  const [saving, setSaving] = useState<string | null>(null); // label of the rating being saved
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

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

  const factor = session ? session.servings / (session.original.servings || session.servings) : 1;
  const scaled: RecipeIngredient[] = useMemo(
    () =>
      session ? session.ingredients.map((i) => ({ ...i, quantity: scaleQuantity(String(i.quantity), factor) })) : [],
    [session, factor]
  );

  // Ingredients not in the kitchen (or not enough), at the chosen servings
  const needToBuy = useMemo(
    () =>
      pantryLoaded
        ? scaled.filter((ing) => {
            const { status } = getIngredientStatus(ing, pantry);
            return status === "missing" || status === "not_enough";
          })
        : [],
    [scaled, pantry, pantryLoaded]
  );

  if (doneMessage) {
    return (
      <View style={[styles.container, styles.centered]}>
        <View style={styles.doneIcon}>
          <Check size={32} color={colors.bg} strokeWidth={3} />
        </View>
        <Text style={styles.doneText}>{doneMessage}</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.doneText}>Nothing's cooking right now.</Text>
        <Button title="Back" onPress={() => router.back()} style={{ marginTop: 16, alignSelf: "stretch" }} />
      </View>
    );
  }

  const { original, phase, step, timers, swaps, messages } = session;
  const steps = original.instructions;
  const progress = phase === "prep" ? 0 : phase === "finish" ? 1 : (step + 1) / steps.length;

  function goToStep(index: number) {
    const target = Math.max(0, Math.min(steps.length - 1, index));
    listRef.current?.scrollToIndex({ index: target, animated: true });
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
        rating === "dislike" ? "Thanks. We'll steer away from recipes like this." : "Kitchen updated. Enjoy your meal!"
      );
      setTimeout(() => {
        endCook();
        router.back();
      }, 1400);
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

  return (
    <View style={styles.container}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable onPress={handleClose} hitSlop={10} accessibilityLabel="Leave Cook mode">
          <X size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle} numberOfLines={1}>
          {original.title}
        </Text>
        <Text style={styles.topStep}>
          {phase === "steps" ? `${step + 1} of ${steps.length}` : phase === "prep" ? "Prep" : "Done"}
        </Text>
      </View>
      <View style={styles.progressBg}>
        <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
      </View>

      {phase === "prep" && (
        <>
          <ScrollView contentContainerStyle={styles.prepScroll}>
            <Text style={styles.prepTitle}>{original.title}</Text>
            <Text style={styles.prepMeta}>
              {original.cookTime} · {original.difficulty}
            </Text>

            <View style={styles.servingsRow}>
              <Text style={styles.servingsLabel}>Servings</Text>
              <View style={styles.stepper}>
                <Pressable
                  onPress={() => updateCook({ servings: Math.max(1, session.servings - 1) })}
                  style={styles.stepperButton}
                  hitSlop={6}
                  accessibilityLabel="Fewer servings"
                >
                  <Minus size={18} color={colors.cta.DEFAULT} />
                </Pressable>
                <Text style={styles.servingsValue}>{session.servings}</Text>
                <Pressable
                  onPress={() => updateCook({ servings: Math.min(20, session.servings + 1) })}
                  style={styles.stepperButton}
                  hitSlop={6}
                  accessibilityLabel="More servings"
                >
                  <Plus size={18} color={colors.cta.DEFAULT} />
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionLabel}>Gather these</Text>
            {scaled.map((ing, i) => {
              const have = !!findPantryMatch(ing.name, pantry);
              return (
                <View key={`${ing.name}-${i}`} style={styles.gatherRow}>
                  {have ? (
                    <Check size={17} strokeWidth={2.75} color={colors.accent2[700]} />
                  ) : (
                    <Plus size={17} strokeWidth={2.75} color={colors.accent[800]} />
                  )}
                  <Text style={styles.gatherName}>{ing.name}</Text>
                  <Text style={styles.gatherQty}>
                    {ing.quantity} {ing.unit}
                  </Text>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.footer}>
            <Button title="Start cooking" onPress={handleStart} />
          </View>
          <BoughtSheet
            visible={boughtOpen}
            items={needToBuy}
            busy={addingBought}
            onAddAndStart={addBoughtAndStart}
            onStartAnyway={beginSteps}
            onClose={() => setBoughtOpen(false)}
          />
        </>
      )}

      {phase === "steps" && (
        <>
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
                  <Text style={styles.stepLabel}>
                    Step {index + 1} of {steps.length}
                  </Text>
                  <Text style={styles.stepText}>{item}</Text>

                  {stepTimers.length > 0 && (
                    <View style={styles.timerButtons}>
                      {stepTimers.map((t) => (
                        <Pressable
                          key={t.seconds}
                          onPress={() => {
                            startTimer(`Step ${index + 1}`, t.seconds);
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          }}
                          style={({ pressed }) => [styles.timerButton, pressed && { opacity: 0.7 }]}
                        >
                          <Timer size={16} color={colors.cta.DEFAULT} />
                          <Text style={styles.timerButtonText}>Start {t.label} timer</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {stepIngredients.length > 0 && (
                    <View style={styles.stepIngredients}>
                      <Text style={styles.sectionLabel}>For this step</Text>
                      {stepIngredients.map((ing, i) => (
                        <Text key={`${ing.name}-${i}`} style={styles.stepIngredient}>
                          • {ing.quantity} {ing.unit} {ing.name}
                        </Text>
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
              style={({ pressed }) => [styles.askBar, pressed && { opacity: 0.8 }]}
            >
              <Sparkles size={17} color={colors.cta.DEFAULT} />
              <Text style={styles.askText}>Ask about this step...</Text>
            </Pressable>
            <View style={styles.navRow}>
              <Button
                title={step === 0 ? "Prep" : "Back"}
                variant="secondary"
                onPress={() => (step === 0 ? updateCook({ phase: "prep" }) : goToStep(step - 1))}
                style={styles.navButton}
              />
              <Button
                title={step === steps.length - 1 ? "Finish" : "Next"}
                onPress={() =>
                  step === steps.length - 1 ? updateCook({ phase: "finish" }) : goToStep(step + 1)
                }
                style={styles.navButton}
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
        </>
      )}

      {phase === "finish" && (
        <ScrollView contentContainerStyle={styles.finishScroll}>
          <Text style={styles.finishTitle}>Nice work!</Text>
          <Text style={styles.finishSub}>How was it?</Text>
          <View style={styles.ratingRow}>
            {RATINGS.map((r) => (
              <Pressable
                key={r.label}
                disabled={saving !== null}
                onPress={() => (r.rating === "dislike" ? setDislikeOpen(true) : complete(r.rating, r.label))}
                style={({ pressed }) => [styles.ratingCard, pressed && { opacity: 0.8 }]}
              >
                {saving === r.label ? (
                  <ActivityIndicator color={colors.cta.DEFAULT} />
                ) : (
                  <Text style={styles.ratingEmoji}>{r.emoji}</Text>
                )}
                <Text style={styles.ratingLabel}>{r.label}</Text>
              </Pressable>
            ))}
          </View>

          {swaps.length > 0 && (
            <Pressable onPress={() => setSaveVersion((v) => !v)} style={styles.versionRow}>
              <View style={[styles.checkbox, saveVersion && styles.checkboxOn]}>
                {saveVersion && <Check size={14} color={colors.bg} strokeWidth={3} />}
              </View>
              <Text style={styles.versionText}>Save my version (with your swaps) to the cookbook</Text>
            </Pressable>
          )}

          <Text style={styles.finishNote}>We'll update your kitchen with what you used.</Text>

          <Pressable
            disabled={saving !== null}
            onPress={() => complete("neutral", "Skip")}
            style={styles.skip}
            hitSlop={8}
          >
            {saving === "Skip" ? (
              <ActivityIndicator color={colors.neutral[600]} />
            ) : (
              <Text style={styles.skipText}>Skip rating</Text>
            )}
          </Pressable>
          <Pressable onPress={() => updateCook({ phase: "steps" })} style={styles.skip} hitSlop={8}>
            <Text style={styles.backToSteps}>← Back to steps</Text>
          </Pressable>

          <DislikeReasonSheet
            recipeTitle={dislikeOpen ? original.title : null}
            onDone={(reason) => {
              setDislikeOpen(false);
              complete("dislike", "Not for me", reason);
            }}
          />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  centered: { justifyContent: "center", alignItems: "center", paddingHorizontal: 32 },
  doneIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  doneText: { ...typ.h4, color: colors.text, textAlign: "center" },
  topBar: {
    paddingTop: 62,
    paddingHorizontal: layout.screenGutter,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  topTitle: { flex: 1, fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.text },
  topStep: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.neutral[600] },
  progressBg: { height: 4, backgroundColor: colors.neutral[300], marginHorizontal: layout.screenGutter, borderRadius: 2 },
  progressFill: { height: 4, backgroundColor: colors.cta.DEFAULT, borderRadius: 2 },
  prepScroll: { paddingHorizontal: layout.screenGutter, paddingTop: 24, paddingBottom: 24 },
  prepTitle: { ...typ.h2, color: colors.text },
  prepMeta: { ...typ.secondary, color: colors.neutral[600], marginTop: 6 },
  servingsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  servingsLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.text },
  stepper: { flexDirection: "row", alignItems: "center", gap: 16 },
  stepperButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  servingsValue: { fontFamily: fonts.bodyBold, fontSize: 18, color: colors.text, minWidth: 24, textAlign: "center" },
  sectionLabel: { ...typ.label, color: colors.neutral[700], marginTop: 24, marginBottom: 10 },
  gatherRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  gatherName: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.text },
  gatherQty: { fontFamily: fonts.body, fontSize: 14, color: colors.neutral[600] },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: 10,
    paddingBottom: 34,
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  timerArea: { paddingHorizontal: layout.screenGutter, paddingTop: 10 },
  stepScroll: { paddingHorizontal: layout.screenGutter, paddingTop: 24, paddingBottom: 24 },
  stepLabel: { ...typ.label, color: colors.accent2[700] },
  stepText: {
    fontFamily: fonts.body,
    fontSize: 24,
    lineHeight: 35,
    color: colors.text,
    marginTop: 12,
  },
  timerButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 20 },
  timerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    borderRadius: radii.pill,
    paddingVertical: 9,
    paddingHorizontal: 14,
    backgroundColor: colors.cta[100],
  },
  timerButtonText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.cta.DEFAULT },
  stepIngredients: { marginTop: 8 },
  stepIngredient: { fontFamily: fonts.body, fontSize: 17, lineHeight: 28, color: colors.text },
  askBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    backgroundColor: colors.surface,
  },
  askText: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.neutral[600] },
  navRow: { flexDirection: "row", gap: 10 },
  navButton: { flex: 1 },
  finishScroll: { paddingHorizontal: layout.screenGutter, paddingTop: 40, paddingBottom: 40, alignItems: "center" },
  finishTitle: { ...typ.h1, color: colors.text, textAlign: "center" },
  finishSub: { ...typ.h4, color: colors.neutral[700], marginTop: 10 },
  ratingRow: { flexDirection: "row", gap: 10, marginTop: 24, alignSelf: "stretch" },
  ratingCard: {
    flex: 1,
    alignItems: "center",
    gap: 8,
    paddingVertical: 18,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.cta.DEFAULT,
    backgroundColor: colors.surface,
    minHeight: 96,
    justifyContent: "center",
  },
  ratingEmoji: { fontSize: 30 },
  ratingLabel: { fontFamily: fonts.bodySemiBold, fontSize: 13, color: colors.text },
  versionRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 22, alignSelf: "stretch" },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.cta.DEFAULT,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: colors.cta.DEFAULT },
  versionText: { flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.text },
  finishNote: { ...typ.secondary, color: colors.neutral[600], marginTop: 22, textAlign: "center" },
  skip: { marginTop: 18, minHeight: 24, justifyContent: "center" },
  skipText: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.neutral[600] },
  backToSteps: { fontFamily: fonts.body, fontSize: 14, color: colors.cta.DEFAULT },
});
