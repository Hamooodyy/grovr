import { Redirect, useLocalSearchParams } from "expo-router";
import type { ComponentType } from "react";
import SignIn from "../(auth)/sign-in";
import SignUp from "../(auth)/sign-up";
import ForgotPassword from "../(auth)/forgot-password";
import { CouldNotConnect } from "../../components/CouldNotConnect";
import { BrandedLoader } from "../../components/BrandedLoader";

/**
 * Development only: opens any screen directly, even ones the auth gate would redirect
 * away from, so it can be screenshotted against the design.
 *   exp://127.0.0.1:8081/--/dev/sign-up?preview=verify
 */
const screens: Record<string, ComponentType> = {
  "sign-in": SignIn,
  "sign-up": SignUp,
  "forgot-password": ForgotPassword,
  launch: BrandedLoader,
  offline: () => <CouldNotConnect onRetry={() => {}} />,
};

export default function DevScreen() {
  const { screen } = useLocalSearchParams<{ screen: string }>();
  const Screen = __DEV__ ? screens[screen] : undefined;
  if (!Screen) return <Redirect href="/(tabs)" />;
  return <Screen />;
}
