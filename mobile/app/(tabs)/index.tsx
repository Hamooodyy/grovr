import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useRouter } from "expo-router";
import { useAuth, useUser } from "@clerk/expo";
import {
  getPantryItems,
  suggestRecipes,
  addToShoppingList,
  PantryItemResponse,
  RecipeResponse,
} from "../../lib/api";
import { layout, radii, role, space, text } from "../../lib/theme";
import { RecipeCard, TopPickCard } from "../../components/RecipeCard";
import { GrovrLogo } from "../../components/GrovrLogo";
import { Row } from "../../components/Row";
import { TextLink } from "../../components/TextLink";
import { usePreview } from "../../lib/dev-preview";
import { AskBar } from "../../components/AskBar";
import { LetsCookButton } from "../../components/LetsCookButton";
import { BrandedLoader } from "../../components/BrandedLoader";
import { Button } from "../../components/Button";
import { Toast } from "../../components/Toast";
import { PantryEditSheet } from "../../components/PantryEditSheet";
import * as SecureStore from "expo-secure-store";
import { askAndRegister, pushPermission } from "../../lib/notifications";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** "Tuesday, December 8" */
function formatDate(): string {
  return new Date().toLocaleDateString("en-US", { weekday: "long", day: "numeric", month: "long" });
}

function daysUntilExpiry(item: PantryItemResponse): number | null {
  if (!item.estimatedExpiry) return null;
  const diff = new Date(item.estimatedExpiry).getTime() - Date.now();
  return Math.round(diff / (1000 * 60 * 60 * 24));
}

/** The status word on a Use soon row: "Today", "2 days" */
function expiryWord(item: PantryItemResponse, days: number | null): string {
  if (days === null) return item.status === "urgent" ? "Use today" : "Use soon";
  if (days <= 0) return "Today";
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** "Cumin, soy sauce, arborio rice and bay leaves" */
function listWords(names: string[]): string {
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "";
  return list.charAt(0).toUpperCase() + list.slice(1);
}

/** Remembers that the daily-idea card was answered, so it shows once */
const DAILY_IDEA_ASKED = "grovr.dailyIdeaAsked";

export default function HomeScreen() {
  const router = useRouter();
  const { getToken, sessionId } = useAuth();
  const { user } = useUser();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [pantry, setPantry] = useState<PantryItemResponse[]>([]);
  const [recipes, setRecipes] = useState<RecipeResponse[]>([]);
  const [recipesLoading, setRecipesLoading] = useState(false);
  const [toast, setToast] = useState("");
  // One-time offer of the daily notification, while iOS hasn't asked yet ("Not now" remembers)
  const [offerDailyIdea, setOfferDailyIdea] = useState(false);
  useEffect(() => {
    (async () => {
      const said = await SecureStore.getItemAsync(DAILY_IDEA_ASKED).catch(() => null);
      if (!said && (await pushPermission()) === "undetermined") setOfferDailyIdea(true);
    })();
  }, []);

  async function answerDailyIdea(turnOn: boolean) {
    setOfferDailyIdea(false);
    await SecureStore.setItemAsync(DAILY_IDEA_ASKED, "yes").catch(() => {});
    if (!turnOn) return;
    const permission = await askAndRegister(() => getTokenRef.current());
    if (permission === "granted") setToast("You'll get one idea a day, around 11:30 AM Eastern.");
  }

  // A Use soon row opens its edit sheet here, which asks "Still good?" first
  const [checking, setChecking] = useState<PantryItemResponse | null>(null);
  const preview = usePreview();
  const previewRef = useRef(preview);
  const scrollRef = useRef<ScrollView>(null);
  previewRef.current = preview;

  // Expired items don't count — recipes ignore them
  const usableCount = pantry.filter((i) => i.status !== "expired").length;
  const hasPantry = usableCount > 0;
  const isBareKitchen = usableCount < 5;

  const useSoon = pantry
    .filter((i) => i.status === "use_soon" || i.status === "urgent")
    .sort((a, b) => {
      const da = daysUntilExpiry(a) ?? 999;
      const db = daysUntilExpiry(b) ?? 999;
      return da - db;
    })
    .slice(0, 4);

  // "Running low" — staples from spice/pantry that are expired or urgent
  const runningLow = pantry
    .filter(
      (i) =>
        (i.category === "spice" || i.category === "pantry") &&
        (i.status === "expired" || i.status === "urgent")
    )
    .slice(0, 4);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(false);
      const token = await getTokenRef.current();
      if (!token) return;

      // Recipes take ~20-30s with gpt-6-luna — load them in the background so Home
      // renders as soon as the kitchen loads, and a recipe failure never blocks it
      setRecipesLoading(true);
      suggestRecipes(token, { count: 2 })
        .then((data) => setRecipes(data.recipes))
        .catch(() => setRecipes([]))
        .finally(() => setRecipesLoading(false));

      // Development previews: an empty kitchen, or a failed load
      if (previewRef.current === "error") throw new Error("preview");
      const pantryData = await getPantryItems(token);
      setPantry(previewRef.current === "bare" ? [] : pantryData.items);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (sessionId) fetchData();
  }, [fetchData, sessionId, preview]);

  async function handleBuildList() {
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const items = runningLow.map((i) => ({
        name: i.name,
        recipeTitle: "Running low",
      }));
      await addToShoppingList(token, items);
      setToast(`${items.length} staple${items.length === 1 ? "" : "s"} added.`);
      setTimeout(() => router.push("/(tabs)/shop"), 600);
    } catch {
      // ignore
    }
  }

  const firstName = user?.firstName ?? "";

  if (loading) return <BrandedLoader />;

  if (error) {
    return (
      <View style={[styles.container, styles.errorWrap]}>
        <Text style={[text.title, { color: role.ink }]} accessibilityRole="header">
          Something went wrong
        </Text>
        <Text style={[text.body, { color: role.muted }]}>
          Couldn't load your kitchen data. Check your connection and try again.
        </Text>
        <Button title="Try again" onPress={fetchData} style={styles.errorButton} />
      </View>
    );
  }

  const openRecipe = (recipe: RecipeResponse) =>
    router.push({ pathname: "/recipe-detail", params: { recipe: JSON.stringify(recipe) } });

  // With food in the kitchen the first pick is the green top pick; without, every pick is a row
  const [topPick, ...otherPicks] = hasPantry ? recipes : [undefined, ...recipes];

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scroll}
        onContentSizeChange={() => {
          if (preview === "bottom") scrollRef.current?.scrollToEnd({ animated: false });
        }}
      >
        {/* Header */}
        <View>
          <View style={styles.dateRow}>
            <GrovrLogo size={32} />
            <Text style={[text.small, { color: role.muted }]}>{formatDate()}</Text>
          </View>
          <Text style={[text.display, { color: role.ink }]} accessibilityRole="header">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </Text>
          {hasPantry && <Text style={[text.body, styles.lead]}>Here's what looks good tonight.</Text>}
        </View>

        {/* Empty or nearly empty kitchen */}
        {isBareKitchen && (
          <View style={styles.bare}>
            <Text style={[text.heading, { color: role.ink }]}>
              {hasPantry ? "Your kitchen is looking bare" : "Your kitchen is empty"}
            </Text>
            <View style={styles.bareActions}>
              <Button title="Add to my kitchen" onPress={() => router.push("/(tabs)/pantry")} />
              <Button title="Explore recipes" variant="secondary" onPress={() => router.push("/(tabs)/recipes")} />
            </View>
          </View>
        )}

        {/* Tonight's picks */}
        {(recipesLoading || recipes.length > 0) && (
          <View style={styles.picks}>
            {!hasPantry && <Text style={[text.heading, { color: role.ink }]}>Based on your tastes</Text>}
            {recipesLoading && (
              <View style={styles.picksLoading}>
                <ActivityIndicator color={role.green} />
                <Text style={[text.small, { color: role.muted }]}>Finding tonight's picks...</Text>
              </View>
            )}
            {topPick && (
              <TopPickCard
                recipe={topPick}
                pantry={pantry}
                onPress={() => openRecipe(topPick)}
                footer={<LetsCookButton recipe={topPick} onGreen />}
              />
            )}
            {otherPicks.map((recipe) =>
              recipe ? (
                <RecipeCard
                  key={recipe.title}
                  recipe={recipe}
                  pantry={pantry}
                  onPress={() => openRecipe(recipe)}
                  footer={<LetsCookButton recipe={recipe} />}
                />
              ) : null
            )}
          </View>
        )}

        {/* Recipe chat entry: always visible, even while picks load */}
        <AskBar />

        {offerDailyIdea && (
          <View style={styles.bare}>
            <View style={{ gap: space[1] }}>
              <Text style={[text.heading, { color: role.ink }]}>Want one idea a day?</Text>
              <Text style={[text.body, { color: role.muted }]}>
                A lunch or dinner idea from what's in your kitchen, around 11:30 AM. Turn it off anytime in Profile.
              </Text>
            </View>
            <View style={styles.bareActions}>
              <Button title="Turn on" onPress={() => answerDailyIdea(true)} />
              <Button title="Not now" variant="quiet" onPress={() => answerDailyIdea(false)} />
            </View>
          </View>
        )}

        {/* Use soon */}
        {hasPantry && useSoon.length > 0 && (
          <View>
            <View style={styles.sectionHeader}>
              <Text style={[text.heading, styles.flex]}>Use soon</Text>
              <TextLink title="See all" onPress={() => router.push("/(tabs)/pantry")} />
            </View>
            <View style={styles.list}>
              {useSoon.map((item) => (
                <Row
                  key={item.id}
                  label={item.name.charAt(0).toUpperCase() + item.name.slice(1)}
                  onPress={() => setChecking(item)}
                  trail={
                    <View style={styles.trail}>
                      <Text style={[text.smallStrong, { color: role.clay }]}>{expiryWord(item, daysUntilExpiry(item))}</Text>
                      <ChevronRight size={18} strokeWidth={1.6} color={role.muted} />
                    </View>
                  }
                />
              ))}
            </View>
            <Text style={[text.small, styles.disclaimer]}>Estimated freshness, not a safety date.</Text>
          </View>
        )}

        {/* Running low */}
        {hasPantry && runningLow.length > 0 && (
          <View>
            <Text style={[text.heading, { color: role.ink }]}>Running low</Text>
            <Text style={[text.small, styles.runningLow]}>
              {listWords(runningLow.map((i) => i.name))} probably need restocking.
            </Text>
            <Button title="Build shopping list" variant="secondary" onPress={handleBuildList} style={styles.buildList} />
          </View>
        )}
      </ScrollView>

      <PantryEditSheet
        item={checking}
        onClose={() => setChecking(null)}
        onSaved={(saved) => setPantry((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))}
        onRemoved={(gone) => {
          setPantry((prev) => prev.filter((p) => p.id !== gone.id));
          setToast(`Removed ${gone.name.toLowerCase()}.`);
        }}
      />
      <Toast message={toast} visible={!!toast} onDismiss={() => setToast("")} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  scroll: { paddingTop: 60, paddingHorizontal: layout.screenGutter, paddingBottom: space[12], gap: 28 },
  flex: { flex: 1, color: role.ink },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: space[3] },
  lead: { color: role.muted, marginTop: space[2] },
  bare: { borderRadius: radii.card, backgroundColor: role.sand, padding: 20, gap: space[4] },
  bareActions: { gap: 10 },
  picks: { gap: space[1] },
  picksLoading: { flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[4] },
  sectionHeader: { flexDirection: "row", alignItems: "center" },
  list: { borderTopWidth: 1, borderTopColor: role.line },
  trail: { flexDirection: "row", alignItems: "center", gap: space[3] },
  disclaimer: { color: role.muted, marginTop: space[3] },
  runningLow: { color: role.muted, marginTop: space[1] },
  buildList: { marginTop: space[3] },
  errorWrap: { justifyContent: "center", paddingHorizontal: layout.screenGutter, paddingTop: layout.screenTop, paddingBottom: space[12], gap: space[2] },
  errorButton: { marginTop: space[4] },
});
