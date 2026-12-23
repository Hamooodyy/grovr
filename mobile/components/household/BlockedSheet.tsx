import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, text } from "../../lib/theme";
import { Button } from "../Button";
import { Sheet } from "../Sheet";

interface BlockedSheetProps {
  /** First name of whose household they're in now; null keeps the sheet closed */
  currentOwner: string | null;
  onClose: () => void;
  /** Leaves the current household, then the accept continues */
  onLeave: () => Promise<void>;
}

/** Accepting while already in a shared household. mobile/grovr-households: HouseholdAcceptBlocked. */
export function BlockedSheet({ currentOwner, onClose, onLeave }: BlockedSheetProps) {
  const [name, setName] = useState(currentOwner ?? "");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (currentOwner) {
      setName(currentOwner);
      setLeaving(false);
    }
  }, [currentOwner]);

  async function leave() {
    setLeaving(true);
    try {
      await onLeave();
    } finally {
      setLeaving(false);
    }
  }

  return (
    <Sheet visible={currentOwner !== null} onClose={leaving ? () => {} : onClose} title="Leave your current household first">
      <Text style={[text.body, { color: role.muted }]}>
        You're in {name}'s household. You can be in one at a time. When you leave, you keep a copy of its kitchen, list and
        recipes.
      </Text>
      <View style={styles.actions}>
        <Button title={leaving ? "Leaving..." : `Leave ${name}'s household`} variant="danger" onPress={leave} disabled={leaving} />
        <Button title="Not now" variant="quiet" onPress={onClose} disabled={leaving} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 10, marginTop: 20 },
});
