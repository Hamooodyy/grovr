import { useSignUp, useAuth } from "@clerk/expo";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { LogoScreen } from "../../components/LogoScreen";
import { TextLink } from "../../components/TextLink";
import { usePreview } from "../../lib/dev-preview";

export default function SignUpScreen() {
  const { signUp } = useSignUp();
  const { isLoaded } = useAuth();
  const router = useRouter();
  const preview = usePreview();
  const [email, setEmail] = useState(preview === "verify" ? "maya@example.com" : "");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [pendingVerification, setPendingVerification] = useState(preview === "verify");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSignUp() {
    if (!isLoaded || !signUp) return;
    setError("");
    setLoading(true);

    try {
      const { error: createError } = await signUp.password({
        emailAddress: email,
        password,
      });

      if (createError) {
        setError(createError.message ?? "Sign up failed");
        return;
      }

      const { error: sendError } = await signUp.verifications.sendEmailCode();
      if (sendError) {
        setError(sendError.message ?? "Could not send verification code");
        return;
      }

      setPendingVerification(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify() {
    if (!isLoaded || !signUp) return;
    setError("");
    setLoading(true);

    try {
      const { error: verifyError } = await signUp.verifications.verifyEmailCode({ code });

      if (verifyError) {
        setError(verifyError.message ?? "Verification failed");
        return;
      }

      const { error: finalizeError } = await signUp.finalize();
      if (finalizeError) {
        setError(finalizeError.message ?? "Could not complete sign up");
        return;
      }

      router.replace("/(tabs)");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  if (pendingVerification) {
    return (
      <LogoScreen title="Verify your email" sentence={`We sent a code to ${email}`}>
        <View style={styles.form}>
          <Field
            label="Verification code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            error={error || undefined}
          />
          <Button title={loading ? "Verifying..." : "Verify"} onPress={handleVerify} disabled={loading} />
        </View>
      </LogoScreen>
    );
  }

  return (
    <LogoScreen
      title="Cook what you already have"
      titleMaxWidth={260}
      headingGap={28}
      footer={
        <View style={styles.footer}>
          <Text style={[text.small, { color: role.muted }]}>Already have an account?</Text>
          <TextLink title="Sign in" onPress={() => router.replace("/(auth)/sign-in")} />
        </View>
      }
    >
      <View style={styles.form}>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          error={error || undefined}
        />
        <Button
          title={loading ? "Creating account..." : "Create account"}
          onPress={handleSignUp}
          disabled={loading}
          style={styles.submit}
        />
        <View nativeID="clerk-captcha" />
      </View>
    </LogoScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  submit: { marginTop: space[1] },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
