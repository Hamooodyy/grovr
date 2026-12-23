import { StyleSheet, View } from "react-native";
import type { HouseholdMember } from "../../lib/api";
import { role, space } from "../../lib/theme";
import { Button } from "../Button";
import { SheetFrame } from "../Sheet";
import { MemberRow } from "./MemberRow";
import { memberName } from "./names";

interface MemberSheetProps {
  /** The member the owner tapped; null keeps the sheet closed */
  member: HouseholdMember | null;
  onClose: () => void;
  onMakeOwner: (m: HouseholdMember) => void;
  onRemove: (m: HouseholdMember) => void;
}

/** Owner taps a member: their row, then Make owner, Remove from household, Cancel. */
export function MemberSheet({ member, onClose, onMakeOwner, onRemove }: MemberSheetProps) {
  return (
    <SheetFrame visible={member !== null} onClose={onClose}>
      <View style={styles.handle} />
      {member ? (
        <>
          <View style={styles.head}>
            <MemberRow initial={memberName(member).charAt(0).toUpperCase()} title={memberName(member)} detail={member.email} divider={false} />
          </View>
          <View style={styles.actions}>
            <Button title="Make owner" variant="secondary" onPress={() => onMakeOwner(member)} />
            <Button title="Remove from household" variant="danger" onPress={() => onRemove(member)} />
            <Button title="Cancel" variant="quiet" onPress={onClose} />
          </View>
        </>
      ) : null}
    </SheetFrame>
  );
}

const styles = StyleSheet.create({
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: space[4], backgroundColor: role.faint },
  head: { marginBottom: space[4], marginTop: -space[2] },
  actions: { gap: 10 },
});
