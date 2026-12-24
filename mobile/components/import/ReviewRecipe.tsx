import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { ChevronRight, Plus, X } from "lucide-react-native";
import type { DietWarning, ImportCredit, ImportedIngredient, ImportedRecipe } from "../../lib/api";
import { icons, inputFix, layout, radii, role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { ConfirmSheet, type ConfirmRequest } from "../ConfirmSheet";
import { amountText } from "./amounts";
import { CreditLine } from "./CreditLine";
import { DietWarningBox, warningDetail } from "./DietWarningBox";
import { IngredientSheet } from "./IngredientSheet";
import { StepSheet } from "./StepSheet";

interface ReviewRecipeProps {
  recipe: ImportedRecipe;
  credit: ImportCredit | null;
  warnings: DietWarning[];
  /** More than 1: the page had several recipes and we took the first */
  recipeCount: number;
  saving: boolean;
  onSave: (recipe: ImportedRecipe) => void;
  onDiscard: () => void;
}

type Editing = { kind: "ingredient"; index: number | null } | { kind: "step"; index: number | null } | null;

/**
 * Check the recipe: every field editable before it's saved. Saved recipes can't be edited yet,
 * so this is the place to fix it. grovr-import design: ImportReview, ImportReviewEstimated,
 * ImportReviewWarning, ImportEditIngredient, ImportEditStep.
 */
export function ReviewRecipe({ recipe: start, credit, warnings, recipeCount, saving, onSave, onDiscard }: ReviewRecipeProps) {
  const [recipe, setRecipe] = useState<ImportedRecipe>(start);
  const [servingsText, setServingsText] = useState(String(start.servings));
  const [editing, setEditing] = useState<Editing>(null);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const set = <K extends keyof ImportedRecipe>(key: K, value: ImportedRecipe[K]) => setRecipe((r) => ({ ...r, [key]: value }));

  // A warning stays only while its ingredient is still in the recipe under that name
  const names = new Set(recipe.ingredients.map((i) => i.name.toLowerCase()));
  const liveWarnings = warnings.filter((w) => names.has(w.ingredient.toLowerCase()));
  const warningsFor = (name: string) => liveWarnings.filter((w) => w.ingredient.toLowerCase() === name.toLowerCase());
  const anyEstimated = recipe.ingredients.some((i) => i.estimated);

  const servings = Number(servingsText);
  const canSave = !!recipe.title.trim() && recipe.ingredients.length > 0 && recipe.instructions.length > 0 && !saving;

  function askDiscard() {
    setConfirm({
      title: "Discard this recipe?",
      message: "It won't be saved to your cookbook.",
      confirmLabel: "Discard",
      tone: "danger",
      cancelLabel: "Keep checking",
      onConfirm: onDiscard,
    });
  }

  function saveIngredient(ingredient: ImportedIngredient) {
    if (editing?.kind !== "ingredient") return;
    const list = [...recipe.ingredients];
    if (editing.index === null) list.push(ingredient);
    else list[editing.index] = ingredient;
    set("ingredients", list);
    setEditing(null);
  }

  function saveStep(step: string) {
    if (editing?.kind !== "step") return;
    const list = [...recipe.instructions];
    if (editing.index === null) list.push(step);
    else list[editing.index] = step;
    set("instructions", list);
    setEditing(null);
  }

  function removeEditing() {
    if (editing?.kind === "ingredient" && editing.index !== null) {
      set("ingredients", recipe.ingredients.filter((_, i) => i !== editing.index));
    } else if (editing?.kind === "step" && editing.index !== null) {
      set("instructions", recipe.instructions.filter((_, i) => i !== editing.index));
    }
    setEditing(null);
  }

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={askDiscard}
          accessibilityRole="button"
          accessibilityLabel="Discard"
          style={({ pressed }) => [styles.close, pressed && { transform: [{ translateY: 2 }] }]}
        >
          <X size={icons.size} strokeWidth={icons.stroke} color={role.ink} />
        </Pressable>
        <Text style={[text.display, styles.title]} accessibilityRole="header">
          Check the recipe
        </Text>
        {credit ? <CreditLine name={credit.name} url={credit.url} /> : null}
        {recipeCount > 1 ? (
          <Text style={[text.small, { color: role.muted }]}>
            That page had {recipeCount} recipes. We took the first.
          </Text>
        ) : null}
        <DietWarningBox warnings={liveWarnings} style={styles.warning} />

        <View style={styles.fields}>
          <View style={styles.field}>
            <Text style={[text.smallStrong, { color: role.ink }]}>Title</Text>
            <TextInput
              value={recipe.title}
              onChangeText={(v) => set("title", v)}
              multiline
              accessibilityLabel="Title"
              style={[text.body, styles.box]}
            />
          </View>
          <View style={styles.field}>
            <Text style={[text.smallStrong, { color: role.ink }]}>Description</Text>
            <TextInput
              value={recipe.description}
              onChangeText={(v) => set("description", v)}
              multiline
              accessibilityLabel="Description"
              style={[text.body, styles.box]}
            />
          </View>
          <View style={styles.trio}>
            {(
              [
                { label: "Time", value: recipe.cookTime, onChange: (v: string) => set("cookTime", v) },
                { label: "Level", value: recipe.difficulty, onChange: (v: string) => set("difficulty", v) },
                {
                  label: "Servings",
                  value: servingsText,
                  onChange: (v: string) => {
                    setServingsText(v.replace(/[^0-9]/g, ""));
                    const n = Number(v);
                    if (Number.isInteger(n) && n >= 1 && n <= 100) set("servings", n);
                  },
                  numeric: true,
                },
              ] as const
            ).map((f) => (
              <View key={f.label} style={styles.trioField}>
                <Text style={[text.small, { color: role.muted }]}>{f.label}</Text>
                <TextInput
                  value={f.value}
                  onChangeText={f.onChange}
                  accessibilityLabel={f.label}
                  keyboardType={"numeric" in f ? "number-pad" : "default"}
                  style={[text.strong, styles.box, styles.small, "numeric" in f && !(servings >= 1) && styles.invalid]}
                />
              </View>
            ))}
          </View>
        </View>

        <Text style={[text.heading, styles.sectionTitle]} accessibilityRole="header">
          Ingredients ({recipe.ingredients.length})
        </Text>
        {anyEstimated ? (
          <View style={styles.estimatedNote}>
            <Text style={[text.small, { color: role.ink }]}>
              <Text style={{ color: role.clay }}>~ </Text>
              Marked amounts are our best guess from the video. Check them before saving.
            </Text>
          </View>
        ) : null}
        <View style={styles.list}>
          {recipe.ingredients.map((ing, i) => {
            const flagged = warningsFor(ing.name);
            const amount = `${amountText(ing.quantity)} ${ing.unit}`;
            return (
              <Pressable
                key={`${i}-${ing.name}`}
                onPress={() => setEditing({ kind: "ingredient", index: i })}
                accessibilityRole="button"
                accessibilityLabel={`Edit ${ing.name}, ${ing.estimated ? "about " : ""}${amount}${flagged.length ? `, ${warningDetail(flagged)}` : ""}`}
                style={({ pressed }) => [styles.ingredient, pressed && { backgroundColor: role.sand }]}
              >
                <View style={styles.amountCol}>
                  <Text style={[text.small, ing.estimated ? styles.estimated : { color: role.muted }]}>
                    {ing.estimated ? `~${amount}` : amount}
                  </Text>
                </View>
                <View style={styles.nameCol}>
                  <Text style={[text.label, { color: role.ink }]}>{ing.name}</Text>
                  {flagged.length ? <Text style={[text.small, { color: role.clay }]}>{warningDetail(flagged)}</Text> : null}
                </View>
                <ChevronRight size={20} strokeWidth={1.8} color={role.muted} />
              </Pressable>
            );
          })}
        </View>
        <Button
          title="Add ingredient"
          variant="secondary"
          icon={<Plus size={20} strokeWidth={1.8} color={role.ink} />}
          onPress={() => setEditing({ kind: "ingredient", index: null })}
          style={styles.add}
        />

        <Text style={[text.heading, styles.sectionTitle]} accessibilityRole="header">
          Method ({recipe.instructions.length})
        </Text>
        <View style={styles.list}>
          {recipe.instructions.map((step, i) => (
            <Pressable
              key={`${i}-${step.slice(0, 20)}`}
              onPress={() => setEditing({ kind: "step", index: i })}
              accessibilityRole="button"
              accessibilityLabel={`Edit step ${i + 1}: ${step}`}
              style={({ pressed }) => [styles.step, pressed && { backgroundColor: role.sand }]}
            >
              <Text style={[text.title, styles.stepNumber]}>{i + 1}</Text>
              <Text style={[text.body, styles.stepText]}>{step}</Text>
              <ChevronRight size={20} strokeWidth={1.8} color={role.muted} style={styles.stepChevron} />
            </Pressable>
          ))}
        </View>
        <Button
          title="Add step"
          variant="secondary"
          icon={<Plus size={20} strokeWidth={1.8} color={role.ink} />}
          onPress={() => setEditing({ kind: "step", index: null })}
          style={styles.add}
        />
      </ScrollView>

      <View style={styles.footer}>
        <Button title={saving ? "Saving..." : "Save to cookbook"} disabled={!canSave} onPress={() => onSave({ ...recipe, title: recipe.title.trim() })} />
        <Button title="Discard" variant="quiet" onPress={askDiscard} disabled={saving} />
      </View>

      <IngredientSheet
        visible={editing?.kind === "ingredient"}
        initial={editing?.kind === "ingredient" && editing.index !== null ? recipe.ingredients[editing.index] : null}
        onSave={saveIngredient}
        onRemove={removeEditing}
        onCancel={() => setEditing(null)}
      />
      <StepSheet
        visible={editing?.kind === "step"}
        number={editing?.kind === "step" && editing.index !== null ? editing.index + 1 : null}
        initial={editing?.kind === "step" && editing.index !== null ? recipe.instructions[editing.index] : ""}
        onSave={saveStep}
        onRemove={removeEditing}
        onCancel={() => setEditing(null)}
      />
      <ConfirmSheet request={confirm} onClose={() => setConfirm(null)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  scroll: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  close: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    borderRadius: radii.round,
    backgroundColor: role.sand,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space[4],
  },
  title: { color: role.ink, marginTop: space[2], marginBottom: space[2] },
  warning: { marginTop: space[4] },
  fields: { gap: 20, marginTop: space[6] },
  field: { gap: space[2] },
  // Title and Description wrap; see inputFix
  box: {
    paddingTop: space[3] - inputFix.wrapShift,
    paddingBottom: space[3] + inputFix.wrapShift,
    paddingHorizontal: space[4],
    borderWidth: 1,
    borderColor: role.outline,
    borderRadius: radii.control,
    backgroundColor: role.paper,
    color: role.ink,
  },
  trio: { flexDirection: "row", gap: space[2] },
  trioField: { flex: 1, gap: 6 },
  small: { ...inputFix.singleLine, height: 48, paddingTop: 0, paddingBottom: 0, paddingHorizontal: space[3] },
  invalid: { borderColor: role.clay },
  sectionTitle: { color: role.ink, marginTop: 40, marginBottom: space[3] },
  estimatedNote: { backgroundColor: role.sand, borderRadius: radii.control, paddingVertical: space[3], paddingHorizontal: space[4], marginBottom: space[2] },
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
  amountCol: { width: 72 },
  estimated: {
    color: role.clay,
    textDecorationLine: "underline",
    textDecorationStyle: "dotted",
    textDecorationColor: role.clay,
    alignSelf: "flex-start",
  },
  nameCol: { flex: 1, gap: 1 },
  step: {
    minHeight: 56,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space[2],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  stepNumber: { color: role.muted, width: 32 },
  stepText: { flex: 1, color: role.ink, paddingTop: 5 },
  stepChevron: { marginTop: 6 },
  add: { marginTop: space[4] },
  footer: {
    paddingHorizontal: layout.screenGutter,
    paddingTop: space[3],
    paddingBottom: layout.footerBottom,
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: role.line,
  },
});
