import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useAuth, useUser } from "@clerk/expo";
import {
  ApiError,
  getHousehold,
  previewHouseholdInvite,
  acceptHouseholdInvite,
  declineHouseholdInvite,
  leaveHousehold,
  type HouseholdView,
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
import { InviteCard } from "../../components/household/InviteCard";
import { AcceptSheet, type AcceptChoice } from "../../components/household/AcceptSheet";
import { BlockedSheet } from "../../components/household/BlockedSheet";
import { ReviewInvitesSheet } from "../../components/household/ReviewInvitesSheet";
import { ConfirmSheet, type ConfirmRequest } from "../../components/ConfirmSheet";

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
  // ── Household invites (cards above tonight's top pick) ──
  const [household, setHousehold] = useState<HouseholdView | null>(null);
  const [dismissedCancelled, setDismissedCancelled] = useState<number[]>([]);
  const [acceptingId, setAcceptingId] = useState<number | null>(null);
  const [acceptChoice, setAcceptChoice] = useState<(AcceptChoice & { inviteId: number }) | null>(null);
  const [blocked, setBlocked] = useState<{ name: string; invite: HouseholdView["invites"][number] } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const loadHousehold = useCallback(async () => {
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const view = await getHousehold(token);
      setHousehold(view);
      if (view.notice) setToast(view.notice);
    } catch {
      /* Home works without it */
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (sessionId) loadHousehold();
    }, [loadHousehold, sessionId])
  );

  /** iOS can't open a sheet while another is closing */
  const afterSheet = (fn: () => void) => setTimeout(fn, 320);

  async function startAccept(invite: HouseholdView["invites"][number]) {
    setAcceptingId(invite.id);
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const preview = await previewHouseholdInvite(token, invite.id);
      if (preview.blockedBy) setBlocked({ name: preview.blockedBy, invite });
      else if (preview.myItems === 0) await join(invite.id, preview.ownerFirstName, "combine");
      else setAcceptChoice({ ...preview, inviteId: invite.id });
    } catch (err) {
      setToast(err instanceof ApiError && err.code === "invite_cancelled" ? "This invite was cancelled." : "Couldn't open the invite. Please try again.");
      loadHousehold();
    } finally {
      setAcceptingId(null);
    }
  }

  async function join(inviteId: number, ownerFirstName: string, kitchen: "combine" | "theirs") {
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await acceptHouseholdInvite(token, inviteId, kitchen);
      setAcceptChoice(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast(`You joined ${ownerFirstName}'s household.`);
      // The kitchen, list and picks are the household's now
      loadHousehold();
      fetchData();
    } catch (err) {
      setAcceptChoice(null);
      const code = err instanceof ApiError ? err.code : null;
      setToast(
        code === "household_full"
          ? "That household already has 6 people."
          : code === "invite_cancelled"
            ? "This invite was cancelled."
            : code === "in_shared_household"
              ? "Leave your current household first."
              : "Couldn't join. Please try again."
      );
      loadHousehold();
    }
  }

  async function leaveThenAccept() {
    const target = blocked?.invite;
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await leaveHousehold(token);
    } catch (err) {
      setBlocked(null);
      if (err instanceof ApiError && err.code === "owner_must_transfer") {
        afterSheet(() =>
          setConfirm({
            title: "Make someone else the owner first",
            message: "You own your current household. In Profile, tap a member and choose Make owner, then you can leave.",
            confirmLabel: "",
            noticeOnly: true,
            cancelLabel: "OK",
          })
        );
      } else {
        setToast("Couldn't leave. Please try again.");
      }
      return;
    }
    setBlocked(null);
    if (target) afterSheet(() => startAccept(target));
  }

  function askDecline(invite: HouseholdView["invites"][number]) {
    setConfirm({
      title: `Decline ${invite.fromFirstName}'s invite?`,
      message: `You won't join ${invite.householdOwnerFirstName}'s household. ${invite.fromFirstName} can invite you again later.`,
      confirmLabel: "Decline invite",
      busyLabel: "Declining...",
      tone: "danger",
      onConfirm: async () => {
        try {
          const token = await getTokenRef.current();
          if (token) await declineHouseholdInvite(token, invite.id);
        } catch {
          setToast("Couldn't decline. Please try again.");
        }
        await loadHousehold();
      },
    });
  }

  const invites = household?.invites ?? [];
  const cancelled = (household?.cancelledInvites ?? []).filter((c) => !dismissedCancelled.includes(c.id));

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

        {/* Household invites: one card at a time */}
        {invites.length === 1 ? (
          <InviteCard
            kind="one"
            fromFirstName={invites[0].fromFirstName}
            accepting={acceptingId === invites[0].id}
            onAccept={() => startAccept(invites[0])}
            onDecline={() => askDecline(invites[0])}
          />
        ) : invites.length > 1 ? (
          <InviteCard kind="many" names={invites.map((i) => i.fromName)} onReview={() => setReviewing(true)} />
        ) : cancelled.length > 0 ? (
          <InviteCard
            kind="cancelled"
            fromFirstName={cancelled[0].fromFirstName}
            onDismiss={() => setDismissedCancelled((d) => [...d, cancelled[0].id])}
          />
        ) : null}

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
      <AcceptSheet
        choice={acceptChoice}
        onClose={() => setAcceptChoice(null)}
        onJoin={(kitchen) => (acceptChoice ? join(acceptChoice.inviteId, acceptChoice.ownerFirstName, kitchen) : Promise.resolve())}
      />
      <BlockedSheet currentOwner={blocked?.name ?? null} onClose={() => setBlocked(null)} onLeave={leaveThenAccept} />
      <ReviewInvitesSheet
        visible={reviewing}
        invites={invites}
        onClose={() => setReviewing(false)}
        onAccept={(inv) => {
          setReviewing(false);
          afterSheet(() => startAccept(inv));
        }}
        onDecline={(inv) => {
          setReviewing(false);
          afterSheet(() => askDecline(inv));
        }}
      />
      <ConfirmSheet request={confirm} onClose={() => setConfirm(null)} />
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
