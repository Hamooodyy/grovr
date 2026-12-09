import { useSignIn } from "@clerk/expo";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { space } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { LogoScreen } from "../../components/LogoScreen";
import { usePreview } from "../../lib/dev-preview";

type Step = "email" | "code" | "password";

export default function ForgotPasswordScreen() {
  const { signIn } = useSignIn();
  const router = useRouter();
  const preview = usePreview();

  const [email, setEmail] = useState(preview ? "maya@example.com" : "");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<Step>(preview === "code" || preview === "password" ? preview : "email");
  const [error, setError] = useState(preview === "code" ? "That code is not right. Check it and try again." : "");
  const [loading, setLoading] = useState(false);

  async function handleSendCode() {
    if (!signIn || !email.trim()) return;
    setError("");
    setLoading(true);

    try {
      const { error: createError } = await signIn.create({
        identifier: email,
      });
      if (createError) {
        setError(createError.message ?? "Could not find that account");
        setLoading(false);
        return;
      }

      const { error: sendError } = await signIn.resetPasswordEmailCode.sendCode();
      if (sendError) {
        setError(sendError.message ?? "Failed to send reset code");
        setLoading(false);
        return;
      }

      setStep("code");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send reset code";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyCode() {
    if (!signIn || !code.trim()) return;
    setError("");
    setLoading(true);

    try {
      const { error: verifyError } = await signIn.resetPasswordEmailCode.verifyCode({
        code,
      });
      if (verifyError) {
        setError(verifyError.message ?? "That code is not right. Check it and try again.");
        setLoading(false);
        return;
      }

      setStep("password");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Verification failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!signIn || !password.trim()) return;
    setError("");
    setLoading(true);

    try {
      const { error: resetError } = await signIn.resetPasswordEmailCode.submitPassword({
        password,
      });
      if (resetError) {
        setError(resetError.message ?? "Could not reset password");
        setLoading(false);
        return;
      }

      const { error: finalizeError } = await signIn.finalize();
      if (finalizeError) {
        setError(finalizeError.message ?? "Could not complete sign in");
        setLoading(false);
        return;
      }

      router.replace("/(tabs)");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Reset failed";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  const headings: Record<Step, string> = {
    email: "Reset your password",
    code: "Check your email",
    password: "Set a new password",
  };

  const sentences: Record<Step, string> = {
    email: "Enter your email and we'll send a verification code.",
    code: `We sent a code to ${email}. Enter it below.`,
    password: "Choose a new password for your account.",
  };

  const err = error || undefined;

  return (
    <LogoScreen title={headings[step]} sentence={sentences[step]} sentenceMaxWidth={step === "email" ? 250 : undefined}>
      <View style={styles.form}>
        {step === "email" && (
          <>
            <Field
              label="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              error={err}
            />
            <Button
              title={loading ? "Sending..." : "Send reset code"}
              onPress={handleSendCode}
              disabled={loading}
            />
          </>
        )}

        {step === "code" && (
          <>
            <Field
              label="Verification code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              error={err}
            />
            <Button
              title={loading ? "Verifying..." : "Verify code"}
              onPress={handleVerifyCode}
              disabled={loading}
            />
          </>
        )}

        {step === "password" && (
          <>
            <Field
              label="New password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="new-password"
              textContentType="newPassword"
              error={err}
            />
            <Button
              title={loading ? "Resetting..." : "Reset password"}
              onPress={handleResetPassword}
              disabled={loading}
            />
          </>
        )}

        <Button title="Back to sign in" variant="secondary" onPress={() => router.back()} style={styles.back} />
      </View>
    </LogoScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  back: { marginTop: -space[2] },
});
