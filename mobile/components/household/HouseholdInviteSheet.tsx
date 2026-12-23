import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ApiError } from "../../lib/api";
import { role, space, text } from "../../lib/theme";
import { Button } from "../Button";
import { Field } from "../Field";
import { Sheet } from "../Sheet";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The server's household error codes → the design's words */
const ERRORS: Record<string, string> = {
  invalid_email: "Check the email address.",
  own_email: "That's your own email.",
  already_member: "They're already in your household.",
};

interface HouseholdInviteSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Sends the invite; throws ApiError on failure */
  onSend: (email: string) => Promise<void>;
}

/** "Invite to your household": one email field. The parent shows "Invite sent to …" after it closes. */
export function HouseholdInviteSheet({ visible, onClose, onSend }: HouseholdInviteSheetProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (visible) {
      setEmail("");
      setError(undefined);
      setSending(false);
    }
  }, [visible]);

  async function send() {
    const value = email.trim();
    if (!EMAIL.test(value)) {
      setError(ERRORS.invalid_email);
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await onSend(value);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      setError(
        (code && ERRORS[code]) ??
          (err instanceof ApiError && err.serverMessage && err.status < 500 ? err.serverMessage : "Couldn't send. Please try again.")
      );
      setSending(false);
    }
  }

  return (
    <Sheet visible={visible} onClose={onClose} title="Invite to your household">
      <View style={styles.body}>
        <Field
          label="Email"
          placeholder="name@example.com"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            if (error) setError(undefined);
          }}
          error={error}
          helper="Use the email they signed up to Grovr with."
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={send}
        />
        <Text style={[text.small, { color: role.muted }]}>They'll share your kitchen, list, food preferences and recipes.</Text>
      </View>
      <View style={styles.actions}>
        <Button title={sending ? "Sending..." : "Send invite"} onPress={send} disabled={sending || !email.trim()} />
        <Button title="Cancel" variant="quiet" onPress={onClose} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 20 },
  actions: { gap: 10, marginTop: space[6] },
});
