import { useAuth } from "@clerk/expo";
import { useEffect, useRef, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Camera, ClipboardPaste, Image as ImageIcon, Video, X, ChevronRight } from "lucide-react-native";
import {
  ApiError,
  getImportQuota,
  getVideoImport,
  importRecipe,
  readVideoImport,
  removeVideoImport,
  saveImportedRecipe,
  startVideoImport,
  uploadVideo,
  type ImportedRecipe,
  type ImportQuota,
  type ImportResult,
  type VideoImport,
} from "../lib/api";
import { setFlash } from "../lib/flash";
import { ReviewRecipe } from "../components/import/ReviewRecipe";
import { NotEnough, shortUrl, videoLength, type SourceCardInfo } from "../components/import/NotEnough";
import { pickPhoto, preparePhoto, type PhotoSource } from "../lib/scan-photo";
import { icons, inputFix, layout, radii, role, space, text } from "../lib/theme";
import { usePreview } from "../lib/dev-preview";
import { BackButton } from "../components/BackButton";
import { Button } from "../components/Button";
import { GrovrLogo } from "../components/GrovrLogo";
import { ProgressLine } from "../components/ProgressLine";
import { LOGO_SIZE } from "../components/LogoScreen";
import { Toast } from "../components/Toast";

/**
 * Import a recipe: paste a link or the recipe text, or use a photo or video → Grovr reads it
 * → Check the recipe → save. Nothing is saved until the person checks it.
 * grovr-import/IMPORT.md and design/png: Import, ImportPasted, ImportLimit, ImportReading.
 */

// The Paste button needs the clipboard module, which is only in builds made after it was added.
// Without it the button is hidden and people paste by long-pressing the box.
let Clipboard: typeof import("expo-clipboard") | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Clipboard = require("expo-clipboard");
} catch {
  Clipboard = null;
}

/** Pasted text this short that isn't a link can't hold a recipe */
const MIN_TEXT_CHARS = 20;

/** Up to 3 minutes; checked on the phone first so nothing is uploaded for nothing */
const MAX_VIDEO_SECONDS = 180;
/** How often "Watching the video" checks whether the recipe is ready */
const POLL_MS = 3000;

/** What a read can end in: the server's answers, plus video failures */
type Outcome = ImportResult | { status: "too_long" } | { status: "failed" };

/** What was tried last, so "Try again" repeats it and the "not enough" card can show it */
type LastTry =
  | { kind: "paste"; text: string }
  | { kind: "photo"; image: string; uri: string }
  | { kind: "video"; uri: string; seconds: number; mimeType?: string | null };

type Phase =
  | { kind: "pick" }
  | { kind: "reading"; photoUri?: string }
  | { kind: "watching"; importId: number | null } // null while the video uploads
  | { kind: "result"; result: Outcome; videoImportId?: number };

/** A video import as the screens see it */
function videoOutcome(v: Extract<VideoImport, { status: "ready" | "failed" }>): Outcome {
  if (v.status === "ready") return { status: "ready", recipe: v.recipe, credit: null, warnings: v.warnings, recipeCount: v.recipeCount, remaining: null };
  return v.error === "not_recipe" ? { status: "not_recipe" } : v.error === "too_long" ? { status: "too_long" } : { status: "failed" };
}

// Development previews only: the review states in the design
const SAMPLE_PASTA: ImportResult = {
  status: "ready",
  credit: { url: "https://www.tiktok.com/@lindsay.cooks/video/7451923804", name: "@lindsay.cooks" },
  warnings: [],
  recipeCount: 1,
  remaining: 7,
  recipe: {
    title: "Creamy chili crisp pasta",
    description: "Spicy, garlicky noodles in a quick butter and parmesan sauce.",
    cookTime: "20 min",
    difficulty: "Easy",
    servings: 2,
    ingredients: [
      { name: "Spaghetti", quantity: "8", unit: "oz", estimated: false },
      { name: "Chili crisp", quantity: "2", unit: "tbsp", estimated: true },
      { name: "Garlic", quantity: "3", unit: "clove", estimated: false },
      { name: "Butter", quantity: "2", unit: "tbsp", estimated: false },
      { name: "Parmesan, grated", quantity: "0.5", unit: "cup", estimated: true },
      { name: "Scallions", quantity: "2", unit: "ct", estimated: false },
      { name: "Soy sauce", quantity: "1", unit: "tbsp", estimated: false },
      { name: "Pasta water", quantity: "0.5", unit: "cup", estimated: true },
    ],
    instructions: [
      "Cook the spaghetti in salted water. Save half a cup of the water before draining.",
      "Melt the butter in a pan and cook the garlic for 1 minute.",
      "Stir in the chili crisp and soy sauce, then add the pasta and the saved water.",
      "Toss in the parmesan until glossy. Top with sliced scallions.",
    ],
  },
};
const SAMPLE_SHRIMP: ImportResult = {
  status: "ready",
  credit: { url: "https://cooking.nytimes.com/recipes/garlic-butter-shrimp", name: "NYT Cooking" },
  warnings: [{ ingredient: "Shrimp, peeled", label: "Shellfish", list: "never-eat" }],
  recipeCount: 1,
  remaining: 7,
  recipe: {
    title: "Garlic butter shrimp with orzo",
    description: "Juicy shrimp and lemony orzo, all in one pan.",
    cookTime: "25 min",
    difficulty: "Easy",
    servings: 4,
    ingredients: [
      { name: "Shrimp, peeled", quantity: "1", unit: "lbs", estimated: false },
      { name: "Orzo", quantity: "1", unit: "cup", estimated: false },
      { name: "Garlic", quantity: "4", unit: "clove", estimated: false },
      { name: "Butter", quantity: "3", unit: "tbsp", estimated: false },
      { name: "Lemon", quantity: "1", unit: "ct", estimated: false },
    ],
    instructions: ["Toast the orzo in half the butter, then add 2 cups of water and simmer for 10 minutes.", "Add the shrimp and cook for 2 minutes a side."],
  },
};

function previewPhase(preview: string | undefined): Phase {
  if (preview === "reading") return { kind: "reading" };
  if (preview === "watching") return { kind: "watching", importId: null };
  if (preview === "needsvideo") return { kind: "result", result: { status: "needs_video", platform: "tiktok", credit: { url: "https://www.tiktok.com/@lindsay.cooks/video/7451923804", name: "@lindsay.cooks" } } };
  if (preview === "instagram") return { kind: "result", result: { status: "needs_video", platform: "instagram", credit: null } };
  if (preview === "notrecipe") return { kind: "result", result: { status: "not_recipe" } };
  if (preview === "unreachable") return { kind: "result", result: { status: "unreachable" } };
  if (preview === "toolong") return { kind: "result", result: { status: "too_long" } };
  if (preview === "review") return { kind: "result", result: SAMPLE_PASTA };
  if (preview === "warning") return { kind: "result", result: SAMPLE_SHRIMP };
  return { kind: "pick" };
}

function looksLikeLink(value: string): boolean {
  return /^(https?:\/\/)?[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(value.trim());
}

export default function ImportScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const preview = usePreview();

  const [paste, setPaste] = useState(preview === "pasted" ? "https://www.tiktok.com/@lindsay.cooks/video/7451829306614" : "");
  const [quota, setQuota] = useState<ImportQuota | null>(
    preview === "limit"
      ? { import: { limit: 10, used: 10, remaining: 0 }, importVideo: { limit: 5, used: 5, remaining: 0 } }
      : null
  );
  const [phase, setPhase] = useState<Phase>(() => previewPhase(preview));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const run = useRef(0); // a read the person backed out of is ignored
  const last = useRef<LastTry | null>(
    // Development previews: what the design's "not enough" screens show in their cards
    preview === "needsvideo"
      ? { kind: "paste", text: "https://www.tiktok.com/@lindsay.cooks/video/7451923804" }
      : preview === "instagram"
        ? { kind: "paste", text: "https://www.instagram.com/reel/C9xQ2bLs" }
        : preview === "unreachable"
          ? { kind: "paste", text: "https://bestfoodblog.com/recipes/weeknight-ragu" }
          : preview === "notrecipe"
            ? { kind: "video", uri: "", seconds: 48 }
            : preview === "toolong"
              ? { kind: "video", uri: "", seconds: 432 }
              : null
  );
  // Opened from the Cookbook card ("Check it"): show that video import's recipe
  const { importId: cardImport } = useLocalSearchParams<{ importId?: string }>();

  useEffect(() => {
    const id = Number(cardImport);
    if (!cardImport || !Number.isInteger(id) || preview) return;
    setPhase({ kind: "watching", importId: id });
  }, [cardImport, preview]);

  // Watching: check back until the recipe is ready or the read failed
  const watchingId = phase.kind === "watching" ? phase.importId : null;
  useEffect(() => {
    if (watchingId === null) return;
    let stopped = false;
    async function check() {
      try {
        const token = await getToken();
        const v = token ? await getVideoImport(token) : null;
        if (stopped || !v || v.id !== watchingId) return;
        if (v.status !== "reading") setPhase({ kind: "result", result: videoOutcome(v), videoImportId: v.id });
      } catch {
        /* try again on the next tick */
      }
    }
    check();
    const timer = setInterval(check, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [watchingId, getToken]);

  useEffect(() => {
    if (preview) return;
    (async () => {
      try {
        const token = await getToken();
        if (token) setQuota(await getImportQuota(token));
      } catch {
        /* the count just doesn't show */
      }
    })();
  }, [getToken, preview]);

  const outOfImports = quota?.import.remaining === 0;
  const outOfVideos = quota?.importVideo.remaining === 0;
  const trimmed = paste.trim();
  const canRead = !outOfImports && (looksLikeLink(trimmed) || trimmed.length >= MIN_TEXT_CHARS);

  async function read(input: { kind: "paste"; text: string } | { kind: "photo"; image: string }, photoUri?: string) {
    last.current = input.kind === "paste" ? input : { ...input, uri: photoUri ?? "" };
    const mine = ++run.current;
    setError(null);
    setPhase({ kind: "reading", photoUri });
    try {
      const token = await getToken();
      if (!token) throw new Error("Not signed in");
      const result = await importRecipe(token, input);
      if (mine !== run.current) return;
      if (result.status === "ready" && quota) {
        setQuota({ ...quota, import: { ...quota.import, remaining: result.remaining } });
      }
      setPhase({ kind: "result", result });
    } catch (err) {
      if (mine !== run.current) return;
      setPhase({ kind: "pick" });
      if (err instanceof ApiError && err.code === "limit_reached" && quota) {
        setQuota({ ...quota, import: { ...quota.import, remaining: 0 } });
      } else {
        setError(err instanceof ApiError && err.serverMessage ? err.serverMessage : "Something went wrong. Please try again.");
      }
    }
  }

  async function usePhoto(source: PhotoSource) {
    const photo = await pickPhoto(source);
    if (!photo) return;
    try {
      const image = await preparePhoto(photo);
      await read({ kind: "photo", image }, photo.uri);
    } catch {
      setError("We couldn't read that photo. Please try another.");
    }
  }

  async function useVideo() {
    if (outOfVideos) return;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      // Hand over the file as it is, so the loading screen shows at once. Shrinking or converting it
      // here stalls the picker for seconds; the server reads any format with ffmpeg.
      videoExportPreset: ImagePicker.VideoExportPreset.Passthrough,
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current,
      // Passthrough skips the automatic iCloud download, so ask for it
      shouldDownloadFromNetwork: true,
    });
    if (picked.canceled || picked.assets.length === 0) return;
    const asset = picked.assets[0];
    await startVideo({ kind: "video", uri: asset.uri, seconds: (asset.duration ?? 0) / 1000, mimeType: asset.mimeType });
  }

  async function startVideo(video: Extract<LastTry, { kind: "video" }>) {
    last.current = video;
    const seconds = video.seconds;
    if (seconds > MAX_VIDEO_SECONDS + 1) {
      setPhase({ kind: "result", result: { status: "too_long" } });
      return;
    }

    const mine = ++run.current;
    setError(null);
    setPhase({ kind: "watching", importId: null });
    try {
      const token = await getToken();
      if (!token) throw new Error("Not signed in");
      const contentType = video.mimeType?.startsWith("video/") ? video.mimeType : "video/mp4";
      const started = await startVideoImport(token, { durationSeconds: seconds, contentType });
      if (quota?.importVideo.remaining != null) {
        setQuota({ ...quota, importVideo: { ...quota.importVideo, remaining: Math.max(0, quota.importVideo.remaining - 1) } });
      }
      await uploadVideo(started.uploadUrl, started.uploadHeaders, video.uri);
      await readVideoImport(token, started.importId);
      if (mine === run.current) setPhase({ kind: "watching", importId: started.importId });
    } catch (err) {
      if (mine !== run.current) return;
      if (err instanceof ApiError && err.code === "too_long") return setPhase({ kind: "result", result: { status: "too_long" } });
      setPhase({ kind: "pick" });
      if (err instanceof ApiError && err.code === "limit_reached" && quota) {
        setQuota({ ...quota, importVideo: { ...quota.importVideo, remaining: 0 } });
      } else {
        setError(err instanceof ApiError && err.serverMessage ? err.serverMessage : "We couldn't upload that video. Please try again.");
      }
    }
  }

  async function pasteFromClipboard() {
    const value = await Clipboard?.getStringAsync();
    if (value) setPaste(value);
  }

  function backFromReading() {
    run.current++; // ignore the read still on its way; the paste stays
    setPhase({ kind: "pick" });
  }

  if (phase.kind === "watching") {
    // The read carries on on the server either way; the Cookbook card picks it up
    const uploading = phase.importId === null;
    const leave = () => {
      run.current++;
      router.back();
    };
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <BackButton onPress={leave} />
        </View>
        <View style={styles.working}>
          <GrovrLogo size={LOGO_SIZE} animate="loop" />
          <View style={styles.workingWords}>
            <Text style={[text.heading, styles.center, { color: role.ink }]} accessibilityLiveRegion="polite">
              {uploading ? "Uploading the video..." : "Watching the video..."}
            </Text>
            <ProgressLine creepMs={50000} />
            <Text style={[text.small, styles.center, { color: role.muted }]}>
              {uploading
                ? "Stay on this screen while the video uploads."
                : "This takes up to a minute. You can leave, and the recipe will be waiting in your cookbook."}
            </Text>
          </View>
          <Button
            title="Back to cookbook"
            variant="secondary"
            onPress={leave}
            disabled={uploading}
            accessibilityHint={uploading ? "Available once the video has uploaded" : undefined}
            style={styles.background}
          />
        </View>
      </View>
    );
  }

  if (phase.kind === "reading") {
    return (
      <View style={styles.container}>
        <View style={styles.topBar}>
          <BackButton onPress={backFromReading} />
        </View>
        <View style={styles.working}>
          <GrovrLogo size={LOGO_SIZE} animate="loop" />
          <View style={styles.workingWords}>
            <Text style={[text.heading, styles.center, { color: role.ink }]} accessibilityLiveRegion="polite">
              Reading the recipe...
            </Text>
            <ProgressLine creepMs={9000} />
            <Text style={[text.small, styles.center, { color: role.muted }]}>This takes a few seconds.</Text>
          </View>
        </View>
      </View>
    );
  }

  if (phase.kind === "result" && phase.result.status === "ready") {
    const ready = phase.result;
    const videoImportId = phase.videoImportId;
    async function save(recipe: ImportedRecipe) {
      setSaving(true);
      try {
        const token = await getToken();
        if (!token) throw new Error("Not signed in");
        await saveImportedRecipe(token, recipe, ready.credit);
        if (videoImportId) await removeVideoImport(token, videoImportId).catch(() => {});
        setFlash({ message: "Saved to your cookbook" });
        router.back();
      } catch {
        setSaving(false);
        setError("Couldn't save. Please try again.");
      }
    }
    return (
      <>
        <ReviewRecipe
          recipe={ready.recipe}
          credit={ready.credit}
          warnings={ready.warnings}
          recipeCount={ready.recipeCount}
          saving={saving}
          onSave={save}
          onDiscard={async () => {
            if (videoImportId) {
              const token = await getToken();
              if (token) await removeVideoImport(token, videoImportId).catch(() => {});
            }
            router.back();
          }}
        />
        <Toast message={error ?? ""} visible={!!error} onDismiss={() => setError(null)} />
      </>
    );
  }

  if (phase.kind === "result") {
    const outcome = phase.result;
    const tried = last.current;
    const backToPick = () => setPhase({ kind: "pick" });
    const anotherLink = () => {
      setPaste("");
      setPhase({ kind: "pick" });
    };
    // A failure from the Cookbook card: clear it so the card goes
    const leaveCardFailure = async () => {
      if (phase.videoImportId) {
        const token = await getToken();
        if (token) await removeVideoImport(token, phase.videoImportId).catch(() => {});
      }
    };
    const tryAgain = () => {
      if (!tried) return backToPick();
      if (tried.kind === "paste") return read(tried);
      if (tried.kind === "photo") return read({ kind: "photo", image: tried.image }, tried.uri);
      return startVideo(tried);
    };
    const linkCard = (title?: string): SourceCardInfo => {
      const url = tried?.kind === "paste" ? tried.text : "";
      let host = "";
      try {
        host = new URL(/^https?:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, "");
      } catch {
        host = "Link";
      }
      return { icon: "link", title: title ?? host, detail: shortUrl(url) };
    };
    const videoCard: SourceCardInfo = {
      icon: "video",
      title: "Saved video",
      detail: tried?.kind === "video" && tried.seconds > 0 ? videoLength(tried.seconds) : "Your video",
    };
    const chooseVideo = { label: "Upload video", icon: <Video size={20} strokeWidth={1.8} color={role.page} />, onPress: useVideo };

    if (outcome.status === "needs_video") {
      const tiktok = outcome.platform === "tiktok";
      return (
        <NotEnough
          source={tiktok ? linkCard(outcome.credit ? `${outcome.credit.name} on TikTok` : "TikTok video") : linkCard("Instagram reel")}
          title={tiktok ? "This one needs the video" : "Instagram needs the video"}
          body={
            tiktok
              ? "The recipe isn't in the caption. Save the video in TikTok, then upload it here."
              : "Grovr can't open Instagram links. Save the reel in Instagram, then upload it here."
          }
          primary={chooseVideo}
          secondary={{ label: "Try another link", onPress: anotherLink }}
          onBack={backToPick}
        />
      );
    }
    if (outcome.status === "too_long") {
      return (
        <NotEnough
          source={videoCard}
          title="That video is too long"
          body="Videos can be up to 3 minutes. For a longer one, paste the recipe from the caption or a website instead."
          primary={{ label: "Choose another video", onPress: async () => { await leaveCardFailure(); await useVideo(); } }}
          onBack={async () => { await leaveCardFailure(); backToPick(); }}
        />
      );
    }
    if (outcome.status === "unreachable") {
      return (
        <NotEnough
          source={linkCard()}
          title="Couldn't reach that site"
          body="It may be down for a moment. Try again, or paste the recipe as text. This didn't use up an import."
          primary={{ label: "Try again", onPress: tryAgain }}
          secondary={{ label: "Try another link", onPress: anotherLink }}
          onBack={backToPick}
        />
      );
    }
    if (outcome.status === "not_recipe" || outcome.status === "failed") {
      const what = !tried || tried.kind === "video" ? "video" : tried.kind === "photo" ? "photo" : looksLikeLink(tried.text) ? "page" : "text";
      const source: SourceCardInfo =
        what === "video"
          ? videoCard
          : what === "photo"
            ? { icon: "link", title: "Photo", detail: "From your camera or library" }
            : what === "page"
              ? linkCard()
              : { icon: "link", title: "Pasted text", detail: tried?.kind === "paste" ? tried.text.slice(0, 60) : "" };
      const failed = outcome.status === "failed";
      return (
        <NotEnough
          source={source}
          title={failed ? "Something went wrong" : "No recipe found"}
          body={
            failed
              ? `We couldn't read that ${what}. Try again, or paste the recipe as text. This didn't use up an import.`
              : `We couldn't find a recipe in that ${what}. Try another, or paste the recipe as text. This didn't use up an import.`
          }
          primary={{ label: "Try another", onPress: async () => { await leaveCardFailure(); anotherLink(); } }}
          secondary={tried ? { label: "Try again", onPress: async () => { await leaveCardFailure(); tryAgain(); } } : undefined}
          onBack={async () => { await leaveCardFailure(); backToPick(); }}
        />
      );
    }
  }

  const sources: Array<{ key: string; Icon: typeof Camera; title: string; detail?: string; disabled?: boolean; onPress: () => void }> = [
    { key: "camera", Icon: Camera, title: "Take a photo", disabled: outOfImports, onPress: () => usePhoto("camera") },
    { key: "library", Icon: ImageIcon, title: "Choose a photo", disabled: outOfImports, onPress: () => usePhoto("library") },
    {
      key: "video",
      Icon: Video,
      title: "Choose a video",
      detail: outOfVideos ? "You've reached today's video limit" : "Import a TikTok or Instagram recipe. 3\u2011minute limit.",
      disabled: outOfVideos,
      onPress: useVideo,
    },
  ];

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.back}>
          <BackButton onPress={() => router.back()} />
        </View>
        <Text style={[text.display, styles.title]} accessibilityRole="header">
          Import a recipe
        </Text>

        <Text style={[text.smallStrong, styles.label]} nativeID="pasteLabel">
          Link or recipe
        </Text>
        <View style={[styles.pasteBox, outOfImports && styles.disabled]}>
          <View style={styles.pasteRow}>
            <TextInput
              value={paste}
              onChangeText={setPaste}
              editable={!outOfImports}
              multiline
              placeholder={outOfImports ? "Come back tomorrow" : "Paste a link or the recipe text"}
              placeholderTextColor={role.muted}
              accessibilityLabel="Link or recipe"
              accessibilityLabelledBy="pasteLabel"
              autoCapitalize="none"
              autoCorrect={false}
              style={[text.body, styles.pasteInput]}
            />
            {paste ? (
              <Pressable
                onPress={() => setPaste("")}
                accessibilityRole="button"
                accessibilityLabel="Clear"
                hitSlop={6}
                style={({ pressed }) => [styles.clear, pressed && { backgroundColor: role.track }]}
              >
                <X size={18} strokeWidth={1.8} color={role.ink} />
              </Pressable>
            ) : null}
          </View>
          {!paste && Clipboard && !outOfImports ? (
            <Button
              title="Paste"
              variant="secondary"
              compact
              disabled={outOfImports}
              icon={<ClipboardPaste size={18} strokeWidth={1.8} color={role.ink} />}
              onPress={pasteFromClipboard}
              style={styles.pasteButton}
            />
          ) : null}
        </View>

        <Text style={[text.heading, styles.sourcesTitle]} accessibilityRole="header">
          Or use a photo or video
        </Text>
        <View style={styles.sources}>
          {sources.map(({ key, Icon, title, detail, disabled, onPress }) => (
            <Pressable
              key={key}
              onPress={onPress}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!disabled }}
              accessibilityLabel={detail ? `${title}. ${detail}` : title}
              style={({ pressed }) => [styles.source, pressed && { backgroundColor: role.sand }, disabled && styles.disabled]}
            >
              <Icon size={24} strokeWidth={icons.stroke} color={role.green} />
              <View style={styles.sourceWords}>
                <Text style={[text.strong, { color: role.ink }]}>{title}</Text>
                {detail ? <Text style={[text.small, { color: role.muted }]}>{detail}</Text> : null}
              </View>
              <ChevronRight size={20} strokeWidth={1.8} color={role.muted} />
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {error ? (
          <Text style={[text.small, styles.center, { color: role.clay }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : outOfImports ? (
          <Text style={[text.small, styles.center, { color: role.ink }]}>You've reached your daily limit</Text>
        ) : quota?.import.remaining != null ? (
          <Text style={[text.small, styles.center, { color: role.ink }]}>
            {quota.import.remaining} of {quota.import.limit} imports left today
          </Text>
        ) : null}
        <Button title="Read recipe" disabled={!canRead} onPress={() => read({ kind: "paste", text: trimmed })} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  scroll: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter, paddingBottom: space[6] },
  back: { marginBottom: space[4] },
  title: { color: role.ink, marginTop: space[2], marginBottom: space[6] },
  label: { color: role.ink, marginBottom: space[2] },
  pasteBox: {
    minHeight: 120,
    paddingTop: 14 - inputFix.wrapShift, // the box wraps; see inputFix
    paddingBottom: 14,
    paddingHorizontal: space[4],
    borderWidth: 1,
    borderColor: role.outline,
    borderRadius: radii.control,
    backgroundColor: role.paper,
    justifyContent: "space-between",
    gap: space[3],
  },
  pasteRow: { flexDirection: "row", alignItems: "flex-start", gap: space[3] },
  // Long links break anywhere rather than running off the box
  pasteInput: { flex: 1, color: role.ink, padding: 0, minHeight: 24, textAlignVertical: "top" },
  clear: { width: 32, height: 32, borderRadius: radii.round, backgroundColor: role.sand, alignItems: "center", justifyContent: "center" },
  pasteButton: { alignSelf: "flex-start" },
  sourcesTitle: { color: role.ink, marginTop: 36, marginBottom: space[3] },
  sources: { borderTopWidth: 1, borderTopColor: role.line },
  source: {
    minHeight: 76,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: space[4],
    borderBottomWidth: 1,
    borderBottomColor: role.line,
  },
  sourceWords: { flex: 1, gap: 2 },
  disabled: { opacity: 0.45 },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: space[2] },
  center: { textAlign: "center" },
  topBar: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter },
  working: { alignItems: "center", paddingHorizontal: layout.screenGutter, marginTop: 60, gap: space[8] },
  workingWords: { alignSelf: "stretch", alignItems: "center", gap: space[3] },
  background: { alignSelf: "stretch" },
});
