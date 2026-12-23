import { useAuth } from "@clerk/expo";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Alert, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Focus, Refrigerator, RotateCw, ShelvingUnit, Sun, type LucideIcon } from "lucide-react-native";
import { ApiError, addPantryItemsBulk, scanKitchenPhoto, type ScanArea, type ScannedItem } from "../../lib/api";
import { pickPhoto, preparePhoto, type PhotoSource } from "../../lib/scan-photo";
import { layout, radii, role, space, text } from "../../lib/theme";
import { usePreview } from "../../lib/dev-preview";
import { Button } from "../../components/Button";
import { Mark } from "../../components/Mark";
import { ScanPhotos } from "../../components/ScanPhotos";
import { ScanReview } from "../../components/ScanReview";
import { StepHeader } from "../../components/StepHeader";
import { TextLink } from "../../components/TextLink";
import type { EditableItem } from "../../components/ScanItemSheet";

/**
 * Onboarding kitchen scan: fridge, pantry and spice rack photos (each can be skipped),
 * then all photos are read at once, then one review of everything, then Ready.
 * Photos stay in this screen's state; nothing is saved until Add on the review.
 */

const SPOTS: ScanArea[] = ["fridge", "pantry", "spice"];

const SPOT: Record<ScanArea, { step: number; title: string; name: string; label: string; tips: Array<{ Icon: LucideIcon; title: string; body: string }> }> = {
  fridge: {
    step: 3,
    title: "Scan your fridge",
    name: "fridge",
    label: "Fridge",
    tips: [
      { Icon: Refrigerator, title: "Show every shelf", body: "Open the door wide and step back." },
      { Icon: Sun, title: "Labels out", body: "Turn them to face you if you can." },
    ],
  },
  pantry: {
    step: 4,
    title: "Scan your pantry",
    name: "pantry",
    label: "Pantry",
    tips: [
      { Icon: ShelvingUnit, title: "Fit in all the shelves", body: "Cabinets and counters count too." },
      { Icon: Sun, title: "Turn on a light", body: "Dark corners are hard to read." },
    ],
  },
  spice: {
    step: 5,
    title: "Scan your spice rack",
    name: "spice rack",
    label: "Spice rack",
    tips: [
      { Icon: Focus, title: "Get in close", body: "Small labels need a closer shot." },
      { Icon: RotateCw, title: "Labels forward", body: "Jars in a drawer? Lay them face up." },
    ],
  },
};

interface Photo {
  uri: string;
  base64: string;
}

/** Where each photo's read stands. */
type Result =
  | { status: "reading" }
  | { status: "done"; items: ScannedItem[] }
  | { status: "empty" } // no food found
  | { status: "failed" } // connection or server trouble
  | { status: "skipped" }; // no photo, limit reached, or the user moved on without it

type Phase =
  | { kind: "capture"; spot: ScanArea; returnTo?: ScanArea; resend?: boolean }
  | { kind: "reading" }
  | { kind: "error"; spot: ScanArea }
  | { kind: "review" };

/** One list across photos: the same item seen twice becomes one, keeping the surer guess and larger amount. */
function mergeResults(results: Partial<Record<ScanArea, Result>>): ScannedItem[] {
  const byName = new Map<string, ScannedItem>();
  for (const spot of SPOTS) {
    const r = results[spot];
    if (r?.status !== "done") continue;
    for (const item of r.items) {
      const key = item.name.trim().toLowerCase();
      const seen = byName.get(key);
      if (!seen) {
        byName.set(key, item);
      } else {
        byName.set(key, {
          ...seen,
          confidence: seen.confidence === "sure" || item.confidence === "sure" ? "sure" : "guess",
          quantity: Math.max(seen.quantity, item.quantity),
        });
      }
    }
  }
  return [...byName.values()];
}

// Development previews only: sample states for screenshots
const SAMPLE_ITEMS: ScannedItem[] = [
  { name: "Crème fraîche", quantity: 1, unit: "ct", category: "fridge", confidence: "guess" },
  { name: "Smoked paprika", quantity: 1, unit: "ct", category: "spice", confidence: "guess" },
  { name: "Eggs", quantity: 12, unit: "ct", category: "fridge", confidence: "sure" },
  { name: "Cheddar", quantity: 8, unit: "oz", category: "fridge", confidence: "sure" },
  { name: "Carrots", quantity: 1, unit: "bunch", category: "fridge", confidence: "sure" },
  { name: "Basmati rice", quantity: 2, unit: "lbs", category: "pantry", confidence: "sure" },
  { name: "Black beans", quantity: 3, unit: "ct", category: "pantry", confidence: "sure" },
  { name: "Tortillas", quantity: 8, unit: "ct", category: "pantry", confidence: "sure" },
  { name: "Cumin", quantity: 1, unit: "ct", category: "spice", confidence: "sure" },
  { name: "Oregano", quantity: 1, unit: "ct", category: "spice", confidence: "sure" },
  { name: "Chili flakes", quantity: 1, unit: "ct", category: "spice", confidence: "sure" },
];

function previewState(preview: string | undefined): {
  phase: Phase;
  photos: Partial<Record<ScanArea, Photo>>;
  results: Partial<Record<ScanArea, Result>>;
} {
  const blank = { uri: "", base64: "" };
  const all = { fridge: blank, pantry: blank, spice: blank };
  switch (preview) {
    case "pantry":
      return { phase: { kind: "capture", spot: "pantry" }, photos: { fridge: blank }, results: {} };
    case "spice":
      return { phase: { kind: "capture", spot: "spice" }, photos: { fridge: blank, pantry: blank }, results: {} };
    case "reading":
      return { phase: { kind: "reading" }, photos: all, results: { fridge: { status: "done", items: [] }, pantry: { status: "reading" }, spice: { status: "reading" } } };
    case "error":
      return { phase: { kind: "error", spot: "pantry" }, photos: all, results: { pantry: { status: "empty" } } };
    case "review":
    case "item":
      return { phase: { kind: "review" }, photos: all, results: { fridge: { status: "done", items: SAMPLE_ITEMS } } };
    default:
      return { phase: { kind: "capture", spot: "fridge" }, photos: {}, results: {} };
  }
}

export default function OnboardingScanScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const preview = usePreview();
  // Answers from the earlier steps, passed on to Ready untouched
  const params = useLocalSearchParams<Record<string, string>>();

  const start = useRef(previewState(preview)).current;
  const [phase, setPhase] = useState<Phase>(start.phase);
  const [photos, setPhotos] = useState<Partial<Record<ScanArea, Photo>>>(start.photos);
  const [results, setResults] = useState<Partial<Record<ScanArea, Result>>>(start.results);
  const [saving, setSaving] = useState(false);
  const run = useRef(0); // results from an abandoned read are ignored

  const goToReady = () => router.push({ pathname: "/(onboarding)/ready", params });

  // ── Capture ──

  async function handlePick(spot: ScanArea, source: PhotoSource) {
    let picked;
    try {
      picked = await pickPhoto(source);
    } catch {
      Alert.alert(
        source === "camera" ? "Camera unavailable" : "Couldn't open your photos",
        source === "camera" ? "Try choosing a photo from your library instead." : "Please try again."
      );
      return;
    }
    if (!picked) return;
    let base64: string;
    try {
      base64 = await preparePhoto(picked);
    } catch {
      Alert.alert("Couldn't read that photo", "Please try a different photo.");
      return;
    }
    const nextPhotos = { ...photos, [spot]: { uri: picked.uri, base64 } };
    setPhotos(nextPhotos);
    moveOn(spot, nextPhotos);
  }

  function handleSkip(spot: ScanArea) {
    const nextPhotos = { ...photos };
    delete nextPhotos[spot];
    setPhotos(nextPhotos);
    moveOn(spot, nextPhotos);
  }

  /** After a photo is taken or skipped: back to where a retake started, or on to the next spot. */
  function moveOn(spot: ScanArea, nextPhotos: Partial<Record<ScanArea, Photo>>) {
    if (phase.kind !== "capture") return;
    if (phase.resend) {
      // Retaking after a failed read: send only this photo again
      const photo = nextPhotos[spot];
      if (photo) {
        readPhotos({ [spot]: photo }, results);
      } else {
        const next = { ...results, [spot]: { status: "skipped" } as Result };
        setResults(next);
        afterReading(next);
      }
      return;
    }
    if (phase.returnTo) {
      setPhase({ kind: "capture", spot: phase.returnTo });
      return;
    }
    const next = SPOTS[SPOTS.indexOf(spot) + 1];
    if (next) {
      setPhase({ kind: "capture", spot: next });
      return;
    }
    // Last spot done: read every photo at once
    if (SPOTS.every((s) => !nextPhotos[s])) {
      goToReady();
      return;
    }
    readPhotos(nextPhotos, {});
  }

  function handleCaptureBack(spot: ScanArea, returnTo?: ScanArea) {
    if (returnTo) {
      setPhase({ kind: "capture", spot: returnTo });
      return;
    }
    const prev = SPOTS[SPOTS.indexOf(spot) - 1];
    if (prev) setPhase({ kind: "capture", spot: prev });
    else router.back();
  }

  // ── Reading ──

  async function readPhotos(toRead: Partial<Record<ScanArea, Photo>>, previous: Partial<Record<ScanArea, Result>>) {
    const id = ++run.current;
    const spots = SPOTS.filter((s) => toRead[s]);
    let current: Partial<Record<ScanArea, Result>> = { ...previous };
    for (const s of spots) current[s] = { status: "reading" };
    setResults(current);
    setPhase({ kind: "reading" });

    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      /* handled below as a failed read */
    }

    await Promise.all(
      spots.map(async (spot) => {
        let result: Result;
        try {
          if (!token) throw new Error("Not signed in");
          const data = await scanKitchenPhoto(token, { image: toRead[spot]!.base64 });
          result = data.items.length > 0 ? { status: "done", items: data.items } : { status: "empty" };
        } catch (err) {
          if (err instanceof ApiError && err.code === "limit_reached") result = { status: "skipped" };
          else if (err instanceof ApiError && err.code === "no_items") result = { status: "empty" };
          else result = { status: "failed" };
        }
        if (id !== run.current) return;
        current = { ...current, [spot]: result };
        setResults(current);
      })
    );
    // Every photo was skipped (scan limit): no photos left to show, so move on now
    if (id === run.current && !SPOTS.some((s) => current[s] && current[s]?.status !== "skipped")) {
      afterReading(current);
    }
  }

  /** Once every photo is read: the first problem photo, or the review, or straight to Ready. */
  function afterReading(final: Partial<Record<ScanArea, Result>>) {
    const problem = SPOTS.find((s) => final[s]?.status === "empty" || final[s]?.status === "failed");
    if (problem) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setPhase({ kind: "error", spot: problem });
      return;
    }
    if (mergeResults(final).length === 0) {
      goToReady();
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPhase({ kind: "review" });
  }

  function continueWithout(spot: ScanArea) {
    const next = { ...results, [spot]: { status: "skipped" } as Result };
    setResults(next);
    afterReading(next);
  }

  // ── Review ──

  async function handleSave(items: EditableItem[]) {
    setSaving(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Not signed in");
      // Their kitchen's age is unknown, so perishables start partway through their shelf life
      if (!preview) await addPantryItemsBulk(token, items, { startPartway: true });
      goToReady();
    } catch {
      Alert.alert("Couldn't save", "Your items weren't added. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleReviewBack() {
    Alert.alert("Discard these photos?", "Nothing will be added to your kitchen.", [
      { text: "Keep reviewing", style: "cancel" },
      {
        text: "Discard",
        style: "destructive",
        onPress: () => {
          run.current++;
          setResults({});
          setPhase({ kind: "capture", spot: "spice" });
        },
      },
    ]);
  }

  // ── Screens ──

  if (phase.kind === "capture") {
    const spot = SPOT[phase.spot];
    // Earlier spots with a photo, each with a way to retake it
    const earlier = SPOTS.slice(0, SPOTS.indexOf(phase.spot)).filter((s) => photos[s]);
    return (
      <View style={styles.screen}>
        <StepHeader step={spot.step} onBack={() => handleCaptureBack(phase.spot, phase.returnTo)} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={[text.title, styles.title]} accessibilityRole="header">
            {spot.title}
          </Text>
          <View style={styles.list}>
            {spot.tips.map(({ Icon, title, body }) => (
              <View key={title} style={styles.tip}>
                <Icon size={26} strokeWidth={1.6} color={role.green} />
                <View style={styles.tipWords}>
                  <Text style={[text.strong, { color: role.ink }]}>{title}</Text>
                  <Text style={[text.small, { color: role.muted }]}>{body}</Text>
                </View>
              </View>
            ))}
          </View>
          {earlier.length > 0 && (
            <View style={[styles.list, styles.earlier]}>
              {earlier.map((s) => (
                <View key={s} style={styles.added}>
                  <Mark on />
                  <Text style={[text.label, styles.addedLabel]}>{SPOT[s].label} photo added</Text>
                  <TextLink title="Retake" onPress={() => setPhase({ kind: "capture", spot: s, returnTo: phase.spot })} />
                </View>
              ))}
            </View>
          )}
        </ScrollView>
        <View style={styles.footer}>
          <Button title="Take a photo" onPress={() => handlePick(phase.spot, "camera")} />
          <Button title="Choose from library" variant="secondary" onPress={() => handlePick(phase.spot, "library")} />
          <Button title={`Skip the ${spot.name}`} variant="quiet" onPress={() => handleSkip(phase.spot)} />
        </View>
      </View>
    );
  }

  if (phase.kind === "reading") {
    const shown = SPOTS.filter((s) => photos[s] && results[s] && results[s]?.status !== "skipped");
    return (
      <View style={styles.screen}>
        <StepHeader
          step={5}
          onBack={() => {
            run.current++;
            setPhase({ kind: "capture", spot: "spice" });
          }}
        />
        <View style={styles.reading}>
          <ScanPhotos
            photos={shown.map((s) => ({
              key: s,
              label: SPOT[s].label,
              uri: photos[s]!.uri,
              done: results[s]?.status !== "reading",
            }))}
            onFinished={() => {
              if (!preview) afterReading(results);
            }}
          />
        </View>
      </View>
    );
  }

  if (phase.kind === "error") {
    const spot = SPOT[phase.spot];
    const failed = results[phase.spot]?.status === "failed";
    const photo = photos[phase.spot];
    return (
      <View style={styles.screen}>
        <StepHeader step={5} onBack={() => setPhase({ kind: "capture", spot: "spice" })} />
        <View style={styles.errorBody}>
          {photo ? (
            <Image source={{ uri: photo.uri || undefined }} style={styles.errorPhoto} resizeMode="cover" accessibilityLabel={`Your ${spot.name} photo`} />
          ) : null}
          <Text style={[text.title, styles.errorTitle]} accessibilityRole="header">
            {failed ? "Couldn't analyze that photo" : "No food spotted"}
          </Text>
          <Text style={[text.body, styles.center, { color: role.muted }]}>
            {failed
              ? `We couldn't read your ${spot.name} photo. Check your connection and try again. This didn't use up a scan.`
              : `We couldn't find any food in your ${spot.name} photo. Try a closer, well-lit shot.`}
          </Text>
        </View>
        <View style={styles.footer}>
          {failed && photo ? (
            <Button title="Try again" onPress={() => readPhotos({ [phase.spot]: photo }, results)} />
          ) : (
            <Button
              title={`Retake the ${spot.name} photo`}
              onPress={() => setPhase({ kind: "capture", spot: phase.spot, resend: true })}
            />
          )}
          <Button title="Continue without it" variant="quiet" onPress={() => continueWithout(phase.spot)} />
        </View>
      </View>
    );
  }

  return (
    <ScanReview
      title="Review your kitchen"
      header={<StepHeader step={5} onBack={handleReviewBack} />}
      groupByArea
      scanned={mergeResults(results)}
      pantry={[]}
      saving={saving}
      onSubmit={handleSave}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: role.page },
  scroll: { flexGrow: 1, paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  title: { color: role.ink, marginTop: space[8], marginBottom: space[4] },
  list: { borderTopWidth: 1, borderTopColor: role.line },
  tip: { minHeight: 84, flexDirection: "row", alignItems: "center", gap: space[4], borderBottomWidth: 1, borderBottomColor: role.line },
  tipWords: { flex: 1, gap: 2 },
  earlier: { marginTop: "auto" },
  added: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: space[3], borderBottomWidth: 1, borderBottomColor: role.line },
  addedLabel: { flex: 1, color: role.ink },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: 10 },
  reading: { flex: 1, paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  errorBody: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[2], paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  errorPhoto: { width: 150, height: 200, borderRadius: radii.card, backgroundColor: role.track },
  errorTitle: { color: role.ink, textAlign: "center", marginTop: space[6] },
  center: { textAlign: "center" },
});
