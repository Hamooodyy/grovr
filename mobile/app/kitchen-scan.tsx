import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { Alert, Image, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  ApiError,
  addPantryItemsBulk,
  getPantryItems,
  getScanQuota,
  scanKitchenPhoto,
  type PantryItemResponse,
  type ScanArea,
  type ScanQuota,
  type ScannedItem,
} from "../lib/api";
import { pickPhoto, preparePhoto, type PhotoSource } from "../lib/scan-photo";
import { setFlash } from "../lib/flash";
import { layout, radii, role, space, text } from "../lib/theme";
import { DoorOpen, Focus, Sun } from "lucide-react-native";
import { Button } from "../components/Button";
import { BackButton } from "../components/BackButton";
import { usePreview } from "../lib/dev-preview";
import { ScanProgress } from "../components/ScanProgress";
import { ScanReview } from "../components/ScanReview";
import type { EditableItem } from "../components/ScanItemSheet";

/**
 * Kitchen photo scan: take or choose one photo → AI analysis (it picks each item's kitchen tab)
 * → review → save. Nothing is added to the kitchen until the user confirms on the review screen.
 */

type Step = "pick" | "analyzing" | "review" | "error";

const TIPS = [
  { Icon: DoorOpen, title: "Show every shelf", body: "Open the doors wide and step back." },
  { Icon: Sun, title: "Good light, labels out", body: "Turn on a light and face labels out." },
  { Icon: Focus, title: "One spot at a time", body: "Your fridge, a pantry shelf, or your spice rack." },
];

interface ScanErrorState {
  title: string;
  body: string;
  canRetry: boolean; // same photo can be sent again
  outOfScans: boolean;
}

/** The tab that got the most items, so the Kitchen tab opens there after saving. */
function topArea(items: EditableItem[]): ScanArea {
  const counts: Record<ScanArea, number> = { fridge: 0, pantry: 0, spice: 0 };
  items.forEach((i) => counts[i.category]++);
  return (Object.keys(counts) as ScanArea[]).reduce((a, b) => (counts[b] > counts[a] ? b : a), "fridge");
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function KitchenScanScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const [step, setStep] = useState<Step>("pick");
  const [quota, setQuota] = useState<ScanQuota | null>(null);
  const [pantry, setPantry] = useState<PantryItemResponse[]>([]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null); // kept so "Try again" can resend it
  const [finished, setFinished] = useState(false);
  const [scanned, setScanned] = useState<ScannedItem[]>([]);
  const [error, setError] = useState<ScanErrorState | null>(null);
  const [saving, setSaving] = useState(false);
  const leftScreen = useRef(false); // ignore a scan result that arrives after the user backed out

  const outOfScans = quota?.remaining === 0;
  const preview = usePreview();

  // Development previews: reading, review (with the add sheet as "item"), and the error
  useEffect(() => {
    if (!preview) return;
    setPhotoUri("");
    if (preview === "progress") setStep("analyzing");
    if (preview === "review" || preview === "item") {
      setScanned([
        { name: "Crème fraîche", quantity: 1, unit: "ct", category: "fridge", confidence: "guess" },
        { name: "Leftover rice", quantity: 2, unit: "cup", category: "fridge", confidence: "guess" },
        { name: "Eggs", quantity: 12, unit: "ct", category: "fridge", confidence: "sure" },
        { name: "Cheddar", quantity: 8, unit: "oz", category: "fridge", confidence: "sure" },
        { name: "Carrots", quantity: 1, unit: "bunch", category: "fridge", confidence: "sure" },
        { name: "Dijon mustard", quantity: 1, unit: "ct", category: "fridge", confidence: "sure" },
        { name: "Tortillas", quantity: 8, unit: "ct", category: "pantry", confidence: "sure" },
      ]);
      setStep("review");
    }
    if (preview === "error") {
      setError({
        title: "No food spotted",
        body: "We couldn't find any food in that photo. Try a closer, well-lit shot. This didn't use up a scan.",
        canRetry: false,
        outOfScans: false,
      });
      setStep("error");
    }
  }, [preview]);

  useEffect(() => {
    leftScreen.current = false; // reset in case React re-runs this effect (it does in development)
    (async () => {
      try {
        const token = await getTokenRef.current();
        if (!token) return;
        const [quotaData, pantryData] = await Promise.all([getScanQuota(token), getPantryItems(token)]);
        setQuota(quotaData);
        setPantry(pantryData.items);
      } catch {
        /* the screen still works without these; the server enforces the limit */
      }
    })();
    return () => {
      leftScreen.current = true;
    };
  }, []);

  async function handlePick(source: PhotoSource) {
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

    setPhotoUri(picked.uri);
    setFinished(false);
    setStep("analyzing");
    try {
      const base64 = await preparePhoto(picked);
      setPhotoBase64(base64);
      await runScan(base64);
    } catch {
      showError({
        title: "Couldn't read that photo",
        body: "Please try a different photo.",
        canRetry: false,
        outOfScans: false,
      });
    }
  }

  async function runScan(base64: string) {
    setFinished(false);
    setError(null);
    setStep("analyzing");
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const data = await scanKitchenPhoto(token, { image: base64 });
      if (leftScreen.current) return;
      setFinished(true);
      await wait(400); // let the progress bar fill before switching screens
      setQuota((q) => (q ? { ...q, remaining: data.remaining } : q));
      setScanned(data.items);
      setStep("review");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      if (leftScreen.current) return;
      if (err instanceof ApiError && err.code === "limit_reached") {
        setQuota((q) => (q ? { ...q, remaining: 0 } : q));
        showError({
          title: "No scans left today",
          body: `You've used today's ${quota?.limit ?? 3} photo scans. You can scan again tomorrow, or add items by hand.`,
          canRetry: false,
          outOfScans: true,
        });
      } else if (err instanceof ApiError && err.code === "no_items") {
        showError({
          title: "No food spotted",
          body: "We couldn't find any food in that photo. Try a closer, well-lit shot. This didn't use up a scan.",
          canRetry: false,
          outOfScans: false,
        });
      } else {
        showError({
          title: "Couldn't analyze that photo",
          body: "Check your connection and try again. This didn't use up a scan.",
          canRetry: true,
          outOfScans: false,
        });
      }
    }
  }

  function showError(state: ScanErrorState) {
    setError(state);
    setStep("error");
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }

  async function handleSave(items: EditableItem[]) {
    setSaving(true);
    try {
      const token = await getTokenRef.current();
      if (!token) throw new Error("Not signed in");
      const saved = await addPantryItemsBulk(token, items);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      // Anything that has to be kept cold but was put elsewhere gets a mention (and a flag on its row)
      const misplaced = saved.items.filter((i) => i.belongsIn === "fridge" && i.category !== "fridge").length;
      setFlash({
        message:
          `Added ${items.length} item${items.length === 1 ? "" : "s"} to your kitchen.` +
          (misplaced > 0 ? ` ${misplaced} should probably go in the fridge.` : ""),
        area: topArea(items),
      });
      router.back();
    } catch {
      Alert.alert("Couldn't save", "Your items weren't added. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    if (step === "review" && scanned.length > 0) {
      Alert.alert(
        "Discard this scan?",
        "Nothing will be added to your kitchen. This scan still counts toward today's limit.",
        [
          { text: "Keep reviewing", style: "cancel" },
          { text: "Discard", style: "destructive", onPress: () => router.back() },
        ]
      );
      return;
    }
    router.back();
  }

  const back = (
    <View style={styles.topBar}>
      <BackButton onPress={handleBack} />
    </View>
  );

  return (
    <View style={styles.container}>
      {step === "pick" && (
        <>
          {back}
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.heading}>
              <Text style={[text.display, { color: role.ink }]} accessibilityRole="header">
                Scan your kitchen
              </Text>
              <Text style={[text.body, { color: role.muted }]}>For the best results:</Text>
            </View>
            <View style={styles.tips}>
              {TIPS.map(({ Icon, title, body }) => (
                <View key={title} style={styles.tip}>
                  <Icon size={26} strokeWidth={1.6} color={role.green} />
                  <View style={styles.tipWords}>
                    <Text style={[text.strong, { color: role.ink }]}>{title}</Text>
                    <Text style={[text.small, { color: role.muted }]}>{body}</Text>
                  </View>
                </View>
              ))}
            </View>
          </ScrollView>
          <View style={styles.footer}>
            {quota?.remaining != null && (
              <Text style={[text.small, styles.quota]}>
                {outOfScans
                  ? "You've used today's photo scans. You can scan again tomorrow."
                  : `${quota.remaining} of ${quota.limit} scans left today`}
              </Text>
            )}
            <Button title="Take a photo" onPress={() => handlePick("camera")} disabled={outOfScans} />
            <Button title="Choose from library" variant="secondary" onPress={() => handlePick("library")} disabled={outOfScans} />
          </View>
        </>
      )}

      {step === "analyzing" && photoUri !== null && (
        <>
          {back}
          <ScanProgress photoUri={photoUri} finished={finished} />
        </>
      )}

      {step === "review" && (
        <ScanReview header={<View style={styles.reviewBack}><BackButton onPress={handleBack} /></View>} scanned={scanned} pantry={pantry} saving={saving} onSubmit={handleSave} />
      )}

      {step === "error" && error && (
        <>
          {back}
          <View style={styles.errorBody}>
            {photoUri !== null && (
              <Image source={{ uri: photoUri || undefined }} style={styles.errorPhoto} resizeMode="cover" accessibilityLabel="Your photo" />
            )}
            <Text style={[text.title, styles.errorTitle]} accessibilityRole="header">
              {error.title}
            </Text>
            <Text style={[text.body, styles.center, { color: role.muted }]}>{error.body}</Text>
          </View>
          <View style={styles.footer}>
            {error.canRetry && photoBase64 && <Button title="Try again" onPress={() => runScan(photoBase64)} />}
            {error.outOfScans ? (
              <Button title="Back to kitchen" onPress={() => router.back()} />
            ) : (
              <Button
                title="Choose a different photo"
                variant={error.canRetry ? "secondary" : "primary"}
                onPress={() => setStep("pick")}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  topBar: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter, marginBottom: space[4] },
  reviewBack: { paddingTop: layout.screenTop - space[2], marginBottom: -space[1] },
  scroll: { paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  heading: { gap: space[2], marginTop: space[2], marginBottom: space[4] },
  tips: { borderTopWidth: 1, borderTopColor: role.line },
  tip: { minHeight: 84, flexDirection: "row", alignItems: "center", gap: space[4], borderBottomWidth: 1, borderBottomColor: role.line },
  tipWords: { flex: 1, gap: 2, paddingVertical: space[3] },
  quota: { color: role.muted, textAlign: "center", paddingBottom: space[1] },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: space[2] },
  errorBody: { flex: 1, justifyContent: "center", alignItems: "center", gap: space[2], paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  errorPhoto: { width: 150, height: 200, borderRadius: radii.card, backgroundColor: role.track },
  errorTitle: { color: role.ink, textAlign: "center", marginTop: space[6] },
  center: { textAlign: "center" },
});
