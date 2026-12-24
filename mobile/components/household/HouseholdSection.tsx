import { StyleSheet, Text, View } from "react-native";
import { Plus } from "lucide-react-native";
import { HOUSEHOLD_MAX_MEMBERS, type HouseholdMember, type HouseholdView } from "../../lib/api";
import { role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { TextLink } from "../TextLink";
import { MemberRow } from "./MemberRow";
import { memberName } from "./names";

interface HouseholdSectionProps {
  view: HouseholdView;
  onInvite: () => void;
  onCancelInvite: (id: number, email: string) => void;
  /** Owner taps another member */
  onMemberPress: (m: HouseholdMember) => void;
  onLeave: () => void;
}

/**
 * Profile → Household (first section). Solo: one sentence and Invite someone. Shared: members
 * (owner first), pending invites, Invite someone, the shared note; Leave household sits beside the title.
 * mobile/grovr-households: ProfileHouseholdSolo, ProfileHousehold, ProfileHouseholdMember, ProfileHouseholdFull.
 */
export function HouseholdSection({ view, onInvite, onCancelInvite, onMemberPress, onLeave }: HouseholdSectionProps) {
  const alone = view.members.length <= 1;
  const full = view.members.length >= HOUSEHOLD_MAX_MEMBERS;
  const iOwn = view.role === "owner";
  const members = [...view.members].sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : 0));

  const invite = (
    <Button
      title="Invite someone"
      variant="secondary"
      icon={<Plus size={20} strokeWidth={1.8} color={role.ink} />}
      onPress={onInvite}
      disabled={full}
      accessibilityHint={full ? "Households can have up to 6 people." : undefined}
      style={alone && view.sentInvites.length === 0 ? styles.soloButton : styles.button}
    />
  );

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={[text.heading, styles.title]} accessibilityRole="header">
          Household
        </Text>
        {alone ? null : <TextLink title="Leave household" tone="clay" onPress={onLeave} />}
      </View>

      {alone && view.sentInvites.length === 0 ? (
        <>
          <Text style={[text.body, { color: role.ink }]}>Cook with someone? Share your kitchen, list and recipes.</Text>
          {invite}
        </>
      ) : (
        <>
          <View style={styles.list}>
            {members.map((m) => {
              const name = memberName(m);
              const tag = m.role === "owner" && m.isMe ? "Owner  ·  You" : m.role === "owner" ? "Owner" : m.isMe ? "You" : undefined;
              const tappable = iOwn && !m.isMe;
              return (
                <MemberRow
                  key={m.profileId}
                  initial={name.charAt(0).toUpperCase()}
                  title={name}
                  detail={m.email}
                  tag={tappable ? undefined : tag}
                  onPress={tappable ? () => onMemberPress(m) : undefined}
                  accessibilityLabel={[name, m.email, tag?.replace(/\s+·\s+/, ", ")].filter(Boolean).join(", ")}
                />
              );
            })}
            {view.sentInvites.map((inv) => (
              <MemberRow
                key={`invite-${inv.id}`}
                pending
                title={inv.email}
                detail="Invite sent"
                trail={
                  (inv.canCancel ?? inv.sentByMe) ? (
                    <TextLink
                      title="Cancel"
                      tone="ink"
                      onPress={() => onCancelInvite(inv.id, inv.email)}
                      accessibilityLabel={`Cancel invite to ${inv.email}`}
                    />
                  ) : undefined
                }
              />
            ))}
          </View>
          {invite}
          {full ? <Text style={[text.small, styles.fullNote]}>Households can have up to 6 people.</Text> : null}
          {alone ? null : (
            <Text style={[text.small, styles.note]}>You share a kitchen, list, food preferences and cookbook.</Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space[3] },
  list: { borderTopWidth: 1, borderTopColor: role.line },
  // Spacing from the design, on top of the section's 12 gap: list → button 28, sentence → button 16,
  // button → full note 8, → shared note 24
  button: { marginTop: space[4] },
  soloButton: { marginTop: space[1] },
  fullNote: { color: role.muted, marginTop: -space[1] },
  note: { color: role.muted, marginTop: space[3] },
  header: { flexDirection: "row", alignItems: "center", gap: space[3] },
  title: { flex: 1, color: role.ink },
});
