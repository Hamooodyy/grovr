import { StyleSheet, View } from "react-native";
import type { HouseholdView } from "../../lib/api";
import { role, space } from "../../lib/theme";
import { Button } from "../Button";
import { Sheet } from "../Sheet";
import { MemberRow } from "./MemberRow";

type Invite = HouseholdView["invites"][number];

interface ReviewInvitesSheetProps {
  visible: boolean;
  invites: Invite[];
  onClose: () => void;
  onAccept: (invite: Invite) => void;
  onDecline: (invite: Invite) => void;
}

/**
 * Two or more invites: each as a row (same row as the members list) with Accept.
 * Not drawn; built from the spec (HOUSEHOLDS.md section 4).
 */
export function ReviewInvitesSheet({ visible, invites, onClose, onAccept, onDecline }: ReviewInvitesSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Household invites">
      <View style={styles.list}>
        {invites.map((inv) => (
          <MemberRow
            key={inv.id}
            initial={inv.fromName.charAt(0).toUpperCase()}
            title={inv.fromName}
            detail={`${inv.householdOwnerFirstName}'s household`}
            trail={
              <View style={styles.buttons}>
                <Button title="Decline" variant="quiet" small onPress={() => onDecline(inv)} />
                <Button title="Accept" small onPress={() => onAccept(inv)} />
              </View>
            }
          />
        ))}
      </View>
      <View style={styles.actions}>
        <Button title="Not now" variant="quiet" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { borderTopWidth: 1, borderTopColor: role.line },
  buttons: { flexDirection: "row", gap: space[2] },
  actions: { marginTop: 20 },
});
