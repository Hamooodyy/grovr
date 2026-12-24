import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Link, Video } from "lucide-react-native";
import { layout, radii, role, space, text } from "../../lib/theme";
import { BackButton } from "../BackButton";
import { Button } from "../Button";

export interface SourceCardInfo {
  icon: "link" | "video";
  title: string;
  detail: string;
}

interface Action {
  label: string;
  onPress: () => void;
  icon?: ReactNode;
}

interface NotEnoughProps {
  source: SourceCardInfo;
  title: string;
  body: string;
  primary: Action;
  secondary?: Action;
  onBack: () => void;
}

/**
 * The "not enough to work with" screens: the source in a small card, what happened, and the
 * way forward. Centered like ScanError. grovr-import design: ImportNeedsVideo, ImportInstagramLink,
 * ImportNotRecipe, ImportError, ImportVideoTooLong.
 */
export function NotEnough({ source, title, body, primary, secondary, onBack }: NotEnoughProps) {
  const Icon = source.icon === "video" ? Video : Link;
  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <BackButton onPress={onBack} />
      </View>
      <View style={styles.body}>
        <View style={styles.card} accessible accessibilityLabel={`${source.title}, ${source.detail}`}>
          <View style={styles.iconCircle}>
            <Icon size={20} strokeWidth={1.8} color={role.ink} />
          </View>
          <View style={styles.cardWords}>
            <Text style={[text.strong, { color: role.ink }]} numberOfLines={1}>
              {source.title}
            </Text>
            <Text style={[text.small, { color: role.muted }]} numberOfLines={1}>
              {source.detail}
            </Text>
          </View>
        </View>
        <Text style={[text.title, styles.center, { color: role.ink }]} accessibilityRole="header">
          {title}
        </Text>
        <Text style={[text.body, styles.center, { color: role.muted }]}>{body}</Text>
      </View>
      <View style={styles.footer}>
        <Button title={primary.label} icon={primary.icon} onPress={primary.onPress} />
        {secondary ? <Button title={secondary.label} variant="quiet" onPress={secondary.onPress} /> : null}
      </View>
    </View>
  );
}

/** "https://www.tiktok.com/@a/video/1" → "tiktok.com/@a/video/1" for the card */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

/** 48 → "0 min 48 sec", 432 → "7 min 12 sec" */
export function videoLength(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)} min ${s % 60} sec`;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: role.page },
  topBar: { paddingTop: layout.screenTop - space[2], paddingHorizontal: layout.screenGutter },
  body: { flex: 1, justifyContent: "center", alignItems: "center", gap: space[2], paddingHorizontal: layout.screenGutter },
  card: {
    width: 280,
    flexDirection: "row",
    alignItems: "center",
    gap: space[3],
    paddingVertical: 14,
    paddingHorizontal: space[4],
    borderWidth: 1,
    borderColor: role.outline,
    borderRadius: radii.card,
    backgroundColor: role.paper,
    marginBottom: space[6],
  },
  iconCircle: { width: 40, height: 40, borderRadius: radii.round, backgroundColor: role.sand, alignItems: "center", justifyContent: "center" },
  cardWords: { flex: 1, minWidth: 0, gap: 2 },
  center: { textAlign: "center" },
  footer: { paddingHorizontal: layout.screenGutter, paddingTop: space[3], paddingBottom: layout.footerBottom, gap: 10 },
});
