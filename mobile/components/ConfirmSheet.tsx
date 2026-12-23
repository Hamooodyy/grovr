import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../lib/theme";
import { Button } from "./Button";
import { Sheet } from "./Sheet";

export interface ConfirmRequest {
  title: string;
  message: string;
  /** The action's words, e.g. "Remove Sam" */
  confirmLabel: string;
  /** Shown on the button while it runs, e.g. "Removing..." */
  busyLabel?: string;
  /** danger: removing or leaving (clay outline). primary: anything else (green) */
  tone?: "danger" | "primary";
  /** Hide the confirm button: a notice with one way out, e.g. "Make someone else the owner first" */
  noticeOnly?: boolean;
  cancelLabel?: string;
  onConfirm?: () => Promise<void> | void;
}

interface ConfirmSheetProps {
  request: ConfirmRequest | null;
  onClose: () => void;
}

/**
 * Grovr's own confirmation, in place of the phone's alert: a sheet with a heading, a sentence,
 * the action, and Cancel. The sheet stays open (button reads busyLabel) until the action finishes.
 */
export function ConfirmSheet({ request, onClose }: ConfirmSheetProps) {
  const [shown, setShown] = useState<ConfirmRequest | null>(request);
  const [busy, setBusy] = useState(false);

  // Keep the words on screen while the sheet slides away
  useEffect(() => {
    if (request) {
      setShown(request);
      setBusy(false);
    }
  }, [request]);

  async function confirm() {
    if (!request?.onConfirm) return;
    setBusy(true);
    try {
      await request.onConfirm();
    } finally {
      setBusy(false);
      onClose();
    }
  }

  return (
    <Sheet visible={request !== null} onClose={busy ? () => {} : onClose} title={shown?.title}>
      <Text style={[text.body, styles.message]}>{shown?.message}</Text>
      <View style={styles.actions}>
        {shown && !shown.noticeOnly ? (
          <Button
            title={busy ? shown.busyLabel ?? "Working..." : shown.confirmLabel}
            variant={shown.tone === "danger" ? "danger" : "primary"}
            onPress={confirm}
            disabled={busy}
          />
        ) : null}
        <Button title={shown?.cancelLabel ?? "Cancel"} variant="quiet" onPress={onClose} disabled={busy} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  message: { color: role.muted },
  actions: { gap: 10, marginTop: space[6] },
});
