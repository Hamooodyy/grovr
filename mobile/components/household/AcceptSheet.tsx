import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { OptionList } from "../OptionList";
import { OptionRow } from "../OptionRow";
import { Sheet } from "../Sheet";

export interface AcceptChoice {
  myItems: number;
  theirItems: number;
  ownerFirstName: string;
}

interface AcceptSheetProps {
  /** Counts for the sentence; null keeps the sheet closed */
  choice: AcceptChoice | null;
  onClose: () => void;
  onJoin: (kitchen: "combine" | "theirs") => Promise<void>;
}

const items = (n: number) => `${n} item${n === 1 ? "" : "s"}`;

/**
 * "What about your kitchen?" when accepting with items of your own. Combine is the default:
 * Use theirs removes your items for good. mobile/grovr-households: HouseholdAccept.
 */
export function AcceptSheet({ choice, onClose, onJoin }: AcceptSheetProps) {
  const [shown, setShown] = useState<AcceptChoice | null>(choice);
  const [kitchen, setKitchen] = useState<"combine" | "theirs">("combine");
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (choice) {
      setShown(choice);
      setKitchen("combine");
      setJoining(false);
    }
  }, [choice]);

  async function join() {
    setJoining(true);
    try {
      await onJoin(kitchen);
    } finally {
      setJoining(false);
    }
  }

  const c = shown;
  return (
    <Sheet visible={choice !== null} onClose={joining ? () => {} : onClose} title="What about your kitchen?">
      {c ? (
        <View style={styles.body}>
          <Text style={[text.body, { color: role.muted }]}>
            You have {items(c.myItems)} in your kitchen. {c.ownerFirstName}'s household has {c.theirItems}.
          </Text>
          <OptionList>
            <OptionRow
              label="Combine with theirs"
              detail={`Your ${items(c.myItems)} join the household kitchen.`}
              selected={kitchen === "combine"}
              onPress={() => setKitchen("combine")}
            />
            <OptionRow
              label="Use theirs"
              detail={`Your ${items(c.myItems)} are removed and you'll use the household's kitchen.`}
              selected={kitchen === "theirs"}
              onPress={() => setKitchen("theirs")}
            />
          </OptionList>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button title={joining ? "Joining..." : "Join household"} onPress={join} disabled={joining} />
        <Button title="Cancel" variant="quiet" onPress={onClose} disabled={joining} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  actions: { gap: 10, marginTop: 20 },
});
