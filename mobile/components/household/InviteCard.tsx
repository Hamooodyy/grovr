import { StyleSheet, Text, View } from "react-native";
import { radii, role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { GrovrLogo } from "../GrovrLogo";

type InviteCardProps =
  | {
      kind: "one";
      fromFirstName: string;
      onAccept: () => void;
      onDecline: () => void;
      /** Accept is loading while the next sheet opens */
      accepting?: boolean;
    }
  | { kind: "many"; names: string[]; onReview: () => void }
  | { kind: "cancelled"; fromFirstName: string; onDismiss: () => void };

/**
 * Household invites on Home, above tonight's top pick: one card at a time.
 * mobile/grovr-households: HouseholdInviteCard, HouseholdInviteCards, HouseholdInviteCancelled.
 */
export function InviteCard(props: InviteCardProps) {
  const title =
    props.kind === "one"
      ? `${props.fromFirstName} invited you to their household`
      : props.kind === "many"
        ? `${props.names.length} household invites`
        : "This invite was cancelled";
  const sentence =
    props.kind === "one"
      ? `Share a kitchen, shopping list and recipes with ${props.fromFirstName}.`
      : props.kind === "many"
        ? `${listNames(props.names)} each invited you. You can join one.`
        : `${props.fromFirstName} cancelled the invite before you accepted it.`;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <GrovrLogo size={28} />
        <Text style={[text.strong, styles.title]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <Text style={[text.body, { color: role.muted }]}>{sentence}</Text>
      {props.kind === "one" ? (
        <View style={styles.row}>
          <Button
            title={props.accepting ? "Accepting..." : "Accept"}
            compact
            onPress={props.onAccept}
            disabled={props.accepting}
            style={styles.half}
          />
          <Button title="Decline" variant="secondary" compact onPress={props.onDecline} disabled={props.accepting} style={styles.half} />
        </View>
      ) : props.kind === "many" ? (
        <Button title="Review invites" compact onPress={props.onReview} />
      ) : (
        <Button title="Dismiss" variant="secondary" compact onPress={props.onDismiss} />
      )}
    </View>
  );
}

/** "Sam Patel and Jordan Lee", "Sam, Jordan and Alex" */
function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const styles = StyleSheet.create({
  card: { backgroundColor: role.sand, borderRadius: radii.card, padding: 20, gap: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: space[3] },
  title: { flex: 1, color: role.ink },
  row: { flexDirection: "row", gap: space[2] },
  half: { flex: 1 },
});
