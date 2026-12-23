import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import { ActivityIndicator, Alert, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react-native";
import {
  getOnboarding,
  updateOnboarding,
  addNotAFan,
  removeNotAFan,
  NOT_A_FAN,
  deleteAccount,
  type OnboardingData,
} from "../../lib/api";
import { layout, role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { OptionList } from "../../components/OptionList";
import { OptionRow } from "../../components/OptionRow";
import { PillInput } from "../../components/PillInput";
import { RestrictionsPicker } from "../../components/RestrictionsPicker";
import { Row } from "../../components/Row";
import { Tiles } from "../../components/Tiles";
import { Toast } from "../../components/Toast";
import { useCookingBarSpace } from "../../components/ContinueCookingBar";
import { usePreview } from "../../lib/dev-preview";
import { askAndRegister, pushPermission, unregisterPush } from "../../lib/notifications";

/** A heading with its controls 12 below. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[text.heading, { color: role.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const DAILY_IDEA_OPTIONS = [
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
] as const;

const HOUSEHOLD_OPTIONS = [
  { value: "just_me", label: "Just me" },
  { value: "plus_one", label: "Me + one" },
  { value: "family", label: "Family" },
  { value: "roommates", label: "Roommates" },
] as const;

const FREQUENCY_OPTIONS = [
  { value: "daily", label: "Almost every day" },
  { value: "few_times", label: "A few times a week" },
  { value: "once_twice", label: "1–2 times a week" },
  { value: "not_often", label: "Not often" },
] as const;

const TIME_OPTIONS = [
  { value: "15_20", label: "15–20 minutes" },
  { value: "30", label: "30 minutes" },
  { value: "45_60", label: "45–60 minutes" },
  { value: "depends", label: "Depends on the day" },
] as const;

const SERVING_OPTIONS = [
  { value: "1", label: "1 serving" },
  { value: "2", label: "2 servings" },
  { value: "3_4", label: "3–4 servings" },
  { value: "5_plus", label: "5+ servings" },
] as const;

const FOOD_LIKES = [
  "Chicken",
  "Beef",
  "Seafood",
  "Vegetables",
  "Pasta",
  "Rice",
  "Mexican",
  "Asian",
  "Mediterranean",
  "Italian",
  "Healthy & light",
  "Comfort food",
] as const;


export default function ProfileScreen() {
  const { getToken, signOut, sessionId } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  // Profile state
  const [household, setHousehold] = useState<string | null>(null);
  const [frequency, setFrequency] = useState<string | null>(null);
  const [times, setTimes] = useState<string[]>([]);
  const [servings, setServings] = useState<string | null>(null);
  const [likes, setLikes] = useState<string[]>([]);
  const [dislikes, setDislikes] = useState<string[]>([]);
  const [restrictions, setRestrictions] = useState<string[]>([]);
  const [notAFan, setNotAFan] = useState<string[]>([]);
  // The daily notification: our setting, plus whether iOS allows notifications for Grovr
  const [dailyIdea, setDailyIdea] = useState<"on" | "off" | null>(null);
  const [notAFanText, setNotAFanText] = useState("");

  const hasLoaded = useRef(false);
  const barSpace = useCookingBarSpace();
  const preview = usePreview();
  const scrollRef = useRef<ScrollView>(null);

  // Development preview: jump to the top or the bottom
  useEffect(() => {
    if (!preview || loading) return;
    const t = setTimeout(() => {
      if (preview === "bottom") scrollRef.current?.scrollToEnd({ animated: false });
      else scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, 400);
    return () => clearTimeout(t);
  }, [preview, loading]);

  const fetchProfile = useCallback(async () => {
    if (hasLoaded.current) return;
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      const data = await getOnboarding(token);
      setHousehold(data.profile.householdType);
      setFrequency(data.profile.cookingFrequency);
      setTimes(data.profile.cookingTimes ?? []);
      setServings(data.profile.servingSize);
      // On only if both our setting and iOS allow it
      const allowed = (await pushPermission()) === "granted";
      setDailyIdea(allowed && data.profile.notificationsEnabled !== false ? "on" : "off");
      setLikes(
        data.preferences
          .filter((p) => p.type === "like")
          .map((p) => p.preference)
      );
      setDislikes(
        data.preferences
          .filter((p) => p.type === "dislike")
          .map((p) => p.preference)
      );
      setRestrictions(
        data.preferences
          .filter((p) => p.type === "restriction")
          .map((p) => p.preference)
      );
      setNotAFan(data.preferences.filter((p) => p.type === NOT_A_FAN).map((p) => p.preference));
      hasLoaded.current = true;
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (sessionId) fetchProfile();
    }, [fetchProfile, sessionId])
  );

  async function save(updates: Record<string, unknown>) {
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await updateOnboarding(token, updates);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast("Saved");
    } catch {
      setToast("Failed to save");
    }
  }

  function buildPreferences() {
    return [
      ...likes.map((p) => ({ preference: p, type: "like" })),
      ...dislikes.map((p) => ({ preference: p, type: "dislike" })),
      ...restrictions.map((p) => ({ preference: p, type: "restriction" })),
    ];
  }

  // Handlers that update state + save
  function selectHousehold(value: string) {
    setHousehold(value);
    save({ householdType: value });
  }

  function selectFrequency(value: string) {
    setFrequency(value);
    save({ cookingFrequency: value });
  }

  function toggleTime(value: string) {
    const next = times.includes(value)
      ? times.filter((t) => t !== value)
      : [...times, value];
    setTimes(next);
    save({ cookingTimes: next });
  }

  function selectServings(value: string) {
    setServings(value);
    save({ servingSize: value });
  }

  function toggleLike(item: string) {
    const next = likes.includes(item)
      ? likes.filter((l) => l !== item)
      : [...likes, item];
    setLikes(next);
    const prefs = [
      ...next.map((p) => ({ preference: p, type: "like" })),
      ...dislikes.map((p) => ({ preference: p, type: "dislike" })),
      ...restrictions.map((p) => ({ preference: p, type: "restriction" })),
    ];
    save({ preferences: prefs });
  }

  // "Other" dietary restrictions: saved as type "dislike", enforced as a hard rule like the chips
  function addDislike(name: string) {
    if (dislikes.includes(name)) return;
    const next = [...dislikes, name];
    setDislikes(next);
    const prefs = [
      ...likes.map((p) => ({ preference: p, type: "like" })),
      ...next.map((p) => ({ preference: p, type: "dislike" })),
      ...restrictions.map((p) => ({ preference: p, type: "restriction" })),
    ];
    save({ preferences: prefs });
  }

  function removeDislike(item: string) {
    const next = dislikes.filter((d) => d !== item);
    setDislikes(next);
    const prefs = [
      ...likes.map((p) => ({ preference: p, type: "like" })),
      ...next.map((p) => ({ preference: p, type: "dislike" })),
      ...restrictions.map((p) => ({ preference: p, type: "restriction" })),
    ];
    save({ preferences: prefs });
  }

  function toggleRestriction(item: string) {
    const next = restrictions.includes(item)
      ? restrictions.filter((r) => r !== item)
      : [...restrictions, item];
    setRestrictions(next);
    const prefs = [
      ...likes.map((p) => ({ preference: p, type: "like" })),
      ...dislikes.map((p) => ({ preference: p, type: "dislike" })),
      ...next.map((p) => ({ preference: p, type: "restriction" })),
    ];
    save({ preferences: prefs });
  }

  // "Not a fan of" saves through its own route, separate from the preferences list above
  async function addNotAFanItem() {
    const name = notAFanText.trim().toLowerCase();
    if (!name || notAFan.includes(name)) return;
    setNotAFan((prev) => [...prev, name]);
    setNotAFanText("");
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await addNotAFan(token, [name]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast("Saved");
    } catch {
      setNotAFan((prev) => prev.filter((n) => n !== name));
      setToast("Failed to save");
    }
  }

  async function removeNotAFanItem(name: string) {
    setNotAFan((prev) => prev.filter((n) => n !== name));
    try {
      const token = await getTokenRef.current();
      if (!token) return;
      await removeNotAFan(token, name);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast("Saved");
    } catch {
      setNotAFan((prev) => [...prev, name]);
      setToast("Failed to save");
    }
  }

  function handleSignOut() {
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        // This phone stops getting the account's notifications first
        onPress: async () => {
          await unregisterPush(() => getTokenRef.current());
          signOut();
        },
      },
    ]);
  }

  async function selectDailyIdea(value: "on" | "off") {
    if (value === "off") {
      setDailyIdea("off");
      save({ notificationsEnabled: false });
      return;
    }
    const permission = await askAndRegister(() => getTokenRef.current());
    if (permission !== "granted") {
      // iOS only asks once; after that it's the Settings app
      Alert.alert(
        "Notifications are off for Grovr",
        "Turn them on in Settings to get one lunch or dinner idea a day.",
        [
          { text: "Not now", style: "cancel" },
          { text: "Open Settings", onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }
    setDailyIdea("on");
    save({ notificationsEnabled: true });
  }

  function handleDeleteAccount() {
    Alert.alert(
      "Delete account",
      "This will permanently delete your account and all your data. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              const token = await getTokenRef.current();
              if (!token) return;
              await deleteAccount(token);
              await signOut();
            } catch {
              setToast("Failed to delete account");
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, styles.loading]}>
        <ActivityIndicator size="large" color={role.green} />
      </View>
    );
  }

  const chevron = <ChevronRight size={18} strokeWidth={1.6} color={role.muted} />;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scroll, { paddingBottom: space[12] + barSpace }]}

      >
        <Text style={[text.title, { color: role.ink }]} accessibilityRole="header">
          Profile
        </Text>

        <Section title="Who's cooking?">
          <Tiles options={HOUSEHOLD_OPTIONS} selected={household as (typeof HOUSEHOLD_OPTIONS)[number]["value"] | null} onSelect={selectHousehold} />
        </Section>

        <Section title="How often do you cook?">
          <OptionList>
            {FREQUENCY_OPTIONS.map((opt) => (
              <OptionRow
                key={opt.value}
                label={opt.label}
                selected={frequency === opt.value}
                onPress={() => selectFrequency(opt.value)}
              />
            ))}
          </OptionList>
        </Section>

        <Section title="Preferred cook time">
          <OptionList>
            {TIME_OPTIONS.map((opt) => (
              <OptionRow
                key={opt.value}
                kind="check"
                label={opt.label}
                selected={times.includes(opt.value)}
                onPress={() => toggleTime(opt.value)}
              />
            ))}
          </OptionList>
        </Section>

        <Section title="How much do you usually make?">
          <Tiles options={SERVING_OPTIONS} selected={servings as (typeof SERVING_OPTIONS)[number]["value"] | null} onSelect={selectServings} />
        </Section>

        <Section title="What do you like to eat?">
          <View style={styles.chips}>
            {FOOD_LIKES.map((item) => (
              <Chip key={item} label={item} selected={likes.includes(item)} onPress={() => toggleLike(item)} />
            ))}
          </View>
        </Section>

        <Section title="Not a fan of">
          <Text style={[text.small, { color: role.muted }]}>
            We'll leave these out unless you ask for them. Thumbs-down a recipe to add more.
          </Text>
          <PillInput
            label="Food you're not a fan of"
            value={notAFanText}
            onChangeText={setNotAFanText}
            onSubmit={addNotAFanItem}
            placeholder="Olives, eggplant"
          />
          {notAFan.length > 0 && (
            <View style={styles.chips}>
              {notAFan.map((item) => (
                <Chip key={item} label={item} removable onPress={() => removeNotAFanItem(item)} />
              ))}
            </View>
          )}
        </Section>

        <Section title="Dietary restrictions">
          <RestrictionsPicker
            selected={restrictions}
            onToggle={toggleRestriction}
            others={dislikes}
            onAddOther={addDislike}
            onRemoveOther={removeDislike}
          />
        </Section>

        <Section title="Daily idea">
          <Text style={[text.small, { color: role.muted }]}>
            One lunch or dinner idea a day from what's in your kitchen, around 11:30 AM Eastern.
          </Text>
          <Tiles options={DAILY_IDEA_OPTIONS} selected={dailyIdea} onSelect={selectDailyIdea} />
        </Section>

        <Section title="Account">
          <View>
            <OptionList>
              <Row label="Privacy policy" onPress={() => Linking.openURL("https://grovr.app/privacy")} trail={chevron} />
              <Row label="Sign out" onPress={handleSignOut} trail={chevron} />
            </OptionList>
            <Button title="Delete account" variant="danger" onPress={handleDeleteAccount} style={styles.delete} />
          </View>
        </Section>
      </ScrollView>

      <Toast message={toast} visible={!!toast} onDismiss={() => setToast("")} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  loading: { justifyContent: "center", alignItems: "center" },
  scroll: { paddingTop: layout.screenTop, paddingHorizontal: layout.screenGutter, gap: 40 },
  section: { gap: space[3] },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  delete: { marginTop: 20, minHeight: 48 },
});
