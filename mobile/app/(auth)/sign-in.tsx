import { useSignIn, useAuth } from "@clerk/expo";
import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { role, space, text } from "../../lib/theme";
import { Button } from "../../components/Button";
import { Field } from "../../components/Field";
import { LogoScreen } from "../../components/LogoScreen";
import { TextLink } from "../../components/TextLink";

export default function SignInScreen() {
  const { signIn } = useSignIn();
  const { isLoaded } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    if (!isLoaded || !signIn) return;
    setError("");
    setLoading(true);

    try {
      const { error: signInError } = await signIn.password({
        emailAddress: email,
        password,
      });

      if (signInError) {
        setError(signInError.message ?? "Sign in failed");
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
      const msg = err instanceof Error ? err.message : JSON.stringify(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <LogoScreen
      title="Welcome back"
      footer={
        <View style={styles.footer}>
          <Text style={[text.small, styles.center, { color: role.muted }]}>New to Grovr?</Text>
          <Button title="Create an account" variant="secondary" onPress={() => router.push("/(auth)/sign-up")} />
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
          autoComplete="current-password"
          textContentType="password"
          error={error || undefined}
        />
        <Button
          title={loading ? "Signing in..." : "Sign in"}
          onPress={handleSignIn}
          disabled={loading}
          style={styles.submit}
        />
        <TextLink
          title="Forgot password?"
          onPress={() => router.push("/(auth)/forgot-password")}
          style={styles.forgot}
        />
      </View>
    </LogoScreen>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  submit: { marginTop: space[1] },
  forgot: { alignSelf: "center", marginTop: -space[2] },
  footer: { gap: space[3] },
  center: { textAlign: "center" },
});
