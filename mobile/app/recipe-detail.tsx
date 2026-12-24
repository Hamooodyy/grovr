import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@clerk/expo";
import { Check } from "lucide-react-native";
import {
  RecipeResponse,
  PantryItemResponse,
  getPantryItems,
  addToShoppingList,
  deductPantryItems,
  saveRecipe,
  markRecipeCooked,
  getRecipeSteps,
  ApiError,
} from "../lib/api";
import { layout, role, space, text } from "../lib/theme";
import { getIngredientStatus, type IngredientStatus } from "../lib/ingredients";
import { BackButton } from "../components/BackButton";
import { Button } from "../components/Button";
import { TextLink } from "../components/TextLink";
import { Toast } from "../components/Toast";
import { PantryEditSheet } from "../components/PantryEditSheet";
import { requestCook } from "../lib/cook-session";
import { SAMPLE_RECIPE, usePreview } from "../lib/dev-preview";
import { CreditLine } from "../components/import/CreditLine";
import { DietWarningBox } from "../components/import/DietWarningBox";
import type { SavedRecipeResponse } from "../lib/api";


function parseRecipe(raw: string | undefined): RecipeResponse | null {
  try {
    const parsed = JSON.parse(raw || "{}");
    if (!parsed.title || !Array.isArray(parsed.ingredients)) return null;
    return parsed as RecipeResponse;
  } catch {
    return null;
  }
}

export default function RecipeDetailScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const params = useLocalSearchParams<{ recipe: string }>();
  const preview = usePreview();
  // Parsed once per recipe (not every render), so the effects below don't re-run on each render
  const baseRecipe = useMemo(
    () => (preview && !params.recipe ? SAMPLE_RECIPE : parseRecipe(params.recipe)),
    [params.recipe, preview]
  );
  const scrollRef = useRef<ScrollView>(null);

  // Development preview: the whole page, scrolled to the end
  useEffect(() => {
    if (preview !== "full") return;
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 600);
    return () => clearTimeout(t);
  }, [preview]);

  // Recipes from the chat arrive without steps; they're fetched when the recipe is opened
  const hasOwnSteps = (baseRecipe?.instructions?.length ?? 0) > 0;
  const [steps, setSteps] = useState<string[] | null>(hasOwnSteps ? baseRecipe!.instructions : null);
  const [stepsError, setStepsError] = useState(false);
  // The server's message when today's limit on steps is used up (no point retrying)
  const [stepsLimit, setStepsLimit] = useState<string | null>(null);
  const [stepsAttempt, setStepsAttempt] = useState(0);
  const stepsLoading = steps === null && !stepsError;

  const recipe = useMemo(
    () => (baseRecipe ? { ...baseRecipe, instructions: steps ?? [] } : null),
    [baseRecipe, steps]
  );

  const [toast, setToast] = useState("");
  const [addingToList, setAddingToList] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [pantryItems, setPantryItems] = useState<PantryItemResponse[]>([]);
  const [pantryLoaded, setPantryLoaded] = useState(false);
  // "Units don't match. Tap to fix." opens this kitchen item's edit sheet right here
  const [fixing, setFixing] = useState<{ item: PantryItemResponse; hint: string } | null>(null);

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  useEffect(() => {
    if (!baseRecipe || hasOwnSteps) return;
    let cancelled = false;
    setStepsError(false);
    (async () => {
      try {
        const token = await getTokenRef.current();
        if (!token) throw new Error("Not signed in");
        const data = await getRecipeSteps(token, baseRecipe);
        if (!cancelled) setSteps(data.instructions);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.code === "limit_reached") setStepsLimit(err.serverMessage);
        setStepsError(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [baseRecipe, hasOwnSteps, stepsAttempt]);

  useEffect(() => {
    if (!baseRecipe) return;
    async function loadPantry() {
      try {
        const token = await getTokenRef.current();
        if (!token) return;
        const data = await getPantryItems(token);
        setPantryItems(data.items);
        // A preview keeps the sample's own have/missing flags
        setPantryLoaded(!preview);
      } catch { /* ignore */ }
    }
    loadPantry();
  }, [baseRecipe]);

  // Saved imports carry these; every other recipe has none
  const imported = (recipe ?? {}) as Partial<Pick<SavedRecipeResponse, "sourceUrl" | "sourceName" | "dietWarnings" | "importedBy">>;

  if (!recipe) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <BackButton onPress={() => router.back()} />
        </View>
        <View style={styles.errorBody}>
          <Text style={[text.title, { color: role.ink }]} accessibilityRole="header">
            Couldn't load recipe
          </Text>
          <Text style={[text.body, { color: role.muted }]}>The recipe data may be missing. Go back and open it again.</Text>
          <Button title="Go back" onPress={() => router.back()} style={styles.errorButton} />
        </View>
      </View>
    );
  }

  // Status from the live kitchen; until it loads, fall back to the LLM's guess
  const ingredients = (recipe.ingredients ?? []).map((ing) => {
    if (!pantryLoaded) {
      return { ...ing, status: (ing.inPantry ? "have" : "missing") as IngredientStatus, match: undefined };
    }
    return { ...ing, ...getIngredientStatus(ing, pantryItems) };
  });

  const inKitchen = ingredients.filter((i) => i.status === "have" || i.status === "unit_mismatch");
  const needToBuy = ingredients.filter((i) => i.status === "not_enough" || i.status === "missing");

  async function handleAddMissing() {
    setAddingToList(true);
    try {
      const token = await getToken();
      if (!token) return;
      if (needToBuy.length > 0) {
        const items = needToBuy.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          recipeTitle: recipe!.title,
        }));
        await Promise.all([
          addToShoppingList(token, items),
          saveRecipe(token, recipe!),
        ]);
        setToast("Recipe saved and ingredients added to list.");
      } else {
        await saveRecipe(token, recipe!);
        setToast("Recipe saved.");
      }
      setTimeout(() => router.back(), 1200);
    } catch {
      // ignore
    } finally {
      setAddingToList(false);
    }
  }

  function handleLetsCook() {
    if (!recipe) return;
    requestCook(recipe, (recipe as { id?: number }).id, () => router.push("/cook-mode"));
  }

  async function handleCooked() {
    setCooking(true);
    try {
      const token = await getToken();
      if (!token) return;
      // Already in the cookbook → mark that copy cooked; otherwise save it straight into Cooked
      const savedId = (recipe as { id?: number }).id;
      await Promise.all([
        savedId ? markRecipeCooked(token, savedId) : saveRecipe(token, recipe!, { cooked: true }),
        deductPantryItems(token, recipe!.ingredients),
      ]);
      setToast("Kitchen updated. Enjoy!");
      setTimeout(() => router.back(), 1200);
    } catch {
      setCooking(false);
    }
  }

  const busy = stepsLoading || stepsError;

  /** A cookbook-style ingredient line: amount in a 72-wide column, the name, an optional note under it. */
  const ingredientRow = (
    ing: (typeof ingredients)[number],
    key: number,
    have: boolean,
    note?: { text: string; onPress?: () => void }
  ) => (
    <View key={key} style={styles.ingredient}>
      <Text style={[text.small, styles.amount]}>
        {ing.quantity} {ing.unit}
      </Text>
      <View style={styles.flex}>
        <Text style={[text.label, { color: role.ink }]}>{ing.name}</Text>
        {note ? (
          note.onPress ? (
            <Pressable onPress={note.onPress} accessibilityRole="button" hitSlop={8}>
              <Text style={[text.small, { color: role.clay }]}>{note.text}</Text>
            </Pressable>
          ) : (
            <Text style={[text.small, { color: role.clay }]}>{note.text}</Text>
          )
        ) : null}
      </View>
      {have ? <Check size={18} strokeWidth={2} color={role.sage} accessibilityLabel="In your kitchen" /> : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}

      >
        <BackButton onPress={() => router.back()} />

        {/* Title & description */}
        <View style={styles.titleBlock}>
          <Text style={[text.display, { color: role.ink }]} accessibilityRole="header">
            {recipe.title}
          </Text>
          {recipe.description ? <Text style={[text.body, { color: role.muted }]}>{recipe.description}</Text> : null}
          {/* Imported recipes: where it came from, and any conflict with the household's lists when saved */}
          {imported.sourceUrl && imported.sourceName ? <CreditLine name={imported.sourceName} url={imported.sourceUrl} /> : null}
          {imported.importedBy ? (
            <Text style={[text.small, { color: role.muted }]}>
              Imported by {imported.importedBy.you ? "you" : imported.importedBy.name}
            </Text>
          ) : null}
          {imported.dietWarnings?.length ? <DietWarningBox warnings={imported.dietWarnings} style={styles.dietWarning} /> : null}
        </View>

        {/* Facts */}
        <View style={styles.facts}>
          {[
            ["Time", recipe.cookTime],
            ["Level", recipe.difficulty],
            ["Servings", String(recipe.servings)],
          ].map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={[text.small, { color: role.muted }]}>{label}</Text>
              <Text style={[text.strong, { color: role.ink }]}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={styles.sections}>
          {/* In your kitchen */}
          {inKitchen.length > 0 && (
            <View>
              <Text style={[text.heading, styles.sectionTitle]}>In your kitchen</Text>
              <View style={styles.list}>
                {inKitchen.map((ing, i) =>
                  ingredientRow(
                    ing,
                    i,
                    true,
                    ing.status === "unit_mismatch"
                      ? {
                          text: "Units don't match. Tap to fix.",
                          onPress: () =>
                            ing.match &&
                            setFixing({
                              item: ing.match,
                              hint: `This recipe uses ${[ing.quantity, ing.unit].filter(Boolean).join(" ")}. Pick a unit that matches so we can tell if you have enough.`,
                            }),
                        }
                      : undefined
                  )
                )}
              </View>
            </View>
          )}

          {/* You'll need to buy */}
          {needToBuy.length > 0 && (
            <View>
              <Text style={[text.heading, styles.sectionTitle]}>You'll need to buy</Text>
              <View style={styles.list}>
                {needToBuy.map((ing, i) =>
                  ingredientRow(
                    ing,
                    i,
                    false,
                    ing.status === "not_enough" && ing.match
                      ? { text: `Not enough, you have ${ing.match.quantity} ${ing.match.unit}` }
                      : undefined
                  )
                )}
              </View>
            </View>
          )}

          {/* Method: chat recipes load their steps here */}
          <View style={styles.method}>
            <Text style={[text.heading, { color: role.ink }]}>Method</Text>
            {stepsLoading && (
              <View style={styles.stepsLoading}>
                <ActivityIndicator color={role.green} />
                <Text style={[text.small, { color: role.muted }]}>Writing the steps...</Text>
              </View>
            )}
            {stepsError && (
              <View style={styles.stepsError}>
                <Text style={[text.body, { color: role.muted }]}>{stepsLimit ?? "Couldn't load the steps."}</Text>
                {!stepsLimit && (
                  <Button title="Try again" variant="secondary" onPress={() => setStepsAttempt((n) => n + 1)} />
                )}
              </View>
            )}
            {recipe.instructions.map((step, i) => (
              <View key={i} style={styles.step}>
                <Text style={[text.title, styles.stepNumber]}>{i + 1}</Text>
                <Text style={[text.body, styles.stepText]}>{step}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* For people who cooked without Cook mode */}
        <View style={styles.madeIt}>
          {cooking ? (
            <Text style={[text.small, { color: role.muted }]}>Updating your kitchen...</Text>
          ) : (
            <>
              <Text style={[text.small, { color: role.muted }]}>Already made it?</Text>
              <TextLink title="Mark as cooked" onPress={() => !busy && handleCooked()} />
            </>
          )}
        </View>
      </ScrollView>

      {/* The main action stays on screen */}
      <View style={styles.footer}>
        <Button
          title={addingToList ? "Saving..." : needToBuy.length > 0 ? `Add ${needToBuy.length} to list` : "Save recipe"}
          variant="secondary"
          onPress={handleAddMissing}
          disabled={addingToList || busy}
          style={styles.footerSecondary}
        />
        <Button title="Let's cook" onPress={handleLetsCook} disabled={busy} style={styles.footerPrimary} />
      </View>

      <PantryEditSheet
        item={fixing?.item ?? null}
        hint={fixing?.hint}
        onClose={() => setFixing(null)}
        onSaved={(saved) => setPantryItems((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))}
        onRemoved={(gone) => setPantryItems((prev) => prev.filter((p) => p.id !== gone.id))}
      />
      <Toast message={toast} visible={!!toast} onDismiss={() => setToast("")} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  flex: { flex: 1 },
  header: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter },
  scroll: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  titleBlock: { gap: 10, marginTop: space[6] },
  dietWarning: { marginTop: space[2] },
  facts: {
    flexDirection: "row",
    gap: space[4],
    marginTop: space[6],
    paddingVertical: space[4],
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: role.line,
  },
  fact: { flex: 1, gap: 2 },
  sections: { gap: 36, marginTop: space[8] },
  sectionTitle: { color: role.ink, marginBottom: space[3] },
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
  method: { gap: 20 },
  stepsLoading: { flexDirection: "row", alignItems: "center", gap: space[3] },
  stepsError: { gap: space[3] },
  step: { flexDirection: "row", alignItems: "flex-start", gap: space[2] },
  stepNumber: { width: 32, color: role.muted },
  stepText: { flex: 1, color: role.ink, paddingTop: space[1] },
  madeIt: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: space[6] },
  errorBody: { flex: 1, justifyContent: "center", paddingHorizontal: layout.screenGutter, gap: space[2], paddingBottom: space[12] },
  errorButton: { marginTop: space[4] },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: layout.screenGutter,
    paddingTop: space[3],
    paddingBottom: layout.footerBottom,
    borderTopWidth: 1,
    borderTopColor: role.line,
    backgroundColor: role.page,
  },
  footerSecondary: { flex: 1, paddingHorizontal: space[2] },
  footerPrimary: { flex: 1.4 },
});
