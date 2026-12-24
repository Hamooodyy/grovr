import { ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { Stack, useRouter, useSegments } from "expo-router";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import {
  useFonts,
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from "@expo-google-fonts/instrument-sans";
import { getOnboarding } from "../lib/api";
import { askAndRegister } from "../lib/notifications";
import { BrandedLoader } from "../components/BrandedLoader";
import { CouldNotConnect } from "../components/CouldNotConnect";

// Keep the native launch screen (the logo) up until the app can draw its own copy of it
SplashScreen.preventAutoHideAsync().catch(() => {});

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error(
    "Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in .env — get it from the Clerk dashboard"
  );
}

// Context so the ready screen can mark onboarding complete without re-fetching
const OnboardingContext = createContext<{
  markOnboardingDone: () => void;
}>({ markOnboardingDone: () => {} });

export function useOnboarding() {
  return useContext(OnboardingContext);
}

function AuthGate() {
  const { isLoaded, isSignedIn, getToken, sessionId } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [onboardingDone, setOnboardingDone] = useState(false);
  // Onboarding check failed (network/server) — don't assume a new user and send them to onboarding
  const [onboardingError, setOnboardingError] = useState(false);

  function markOnboardingDone() {
    setOnboardingDone(true);
  }

  useEffect(() => {
    if (!isLoaded) return;
    // Development screen previews (app/dev) stay put, signed in or not
    if (__DEV__ && segments[0] === "dev") return;

    if (!isSignedIn) {
      setOnboardingChecked(false);
      setOnboardingDone(false);
      const inAuthGroup = segments[0] === "(auth)";
      if (!inAuthGroup) {
        router.replace("/(auth)/sign-in");
      }
      return;
    }

    // Wait for the session to be fully ready before requesting a token
    if (!sessionId) return;

    // User is signed in — check onboarding status
    if (!onboardingChecked) {
      if (onboardingError) return;
      getToken()
        .then((token) => {
          if (!token) return;
          return getOnboarding(token);
        })
        .then((data) => {
          if (!data) return;
          setOnboardingDone(data.profile.onboardingDone);
          setOnboardingChecked(true);
        })
        .catch(() => {
          setOnboardingError(true);
        });
      return;
    }

    // Onboarding status known — route accordingly
    const inAuthGroup = segments[0] === "(auth)";
    const inOnboarding = segments[0] === "(onboarding)";

    if (inAuthGroup) {
      if (onboardingDone) {
        router.replace("/(tabs)");
      } else {
        router.replace("/(onboarding)/welcome");
      }
    } else if (!onboardingDone && !inOnboarding) {
      router.replace("/(onboarding)/welcome");
    } else if (onboardingDone && inOnboarding) {
      router.replace("/(tabs)");
    }
  }, [isLoaded, isSignedIn, sessionId, onboardingChecked, onboardingDone, onboardingError, segments]);

  // Signed in and set up: ask for notifications the first time (iOS shows its popup only once,
  // to new and existing users who haven't answered yet), then keep this phone registered if allowed
  const ready = isLoaded && !!isSignedIn && onboardingChecked && onboardingDone;
  useEffect(() => {
    if (ready) askAndRegister(getToken);
  }, [ready, sessionId]);

  // Tapping the daily notification opens the recipe chat with its question typed in (not sent).
  // Waits until the app is ready, so the auth routing above can't replace the screen afterwards.
  const tapped = Notifications.useLastNotificationResponse();
  const handledTap = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !tapped || tapped.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = tapped.notification.request.identifier;
    if (handledTap.current === id) return;
    handledTap.current = id;
    const data = tapped.notification.request.content.data as { screen?: unknown; ask?: unknown } | undefined;
    if (data?.screen === "recipe-chat") {
      router.push({ pathname: "/recipe-chat", params: typeof data.ask === "string" ? { ask: data.ask } : {} });
    }
  }, [ready, tapped]);

  if (onboardingError) {
    return <CouldNotConnect onRetry={() => setOnboardingError(false)} />;
  }

  return (
    <OnboardingContext.Provider value={{ markOnboardingDone }}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen
          name="recipe-detail"
          options={{ presentation: "card" }}
        />
        {/* Swipe-back off so a stray swipe can't discard a scan mid-review; the Back button asks first */}
        <Stack.Screen
          name="recipe-chat"
          options={{ presentation: "card" }}
        />
        {/* No swipe-back: a stray swipe mid-recipe shouldn't leave Cook mode */}
        <Stack.Screen
          name="cook-mode"
          options={{ presentation: "card", gestureEnabled: false }}
        />
        <Stack.Screen
          name="kitchen-scan"
          options={{ presentation: "card", gestureEnabled: false }}
        />
        {/* No swipe-back: a stray swipe mustn't drop a recipe being checked; Discard asks first */}
        <Stack.Screen
          name="import"
          options={{ presentation: "card", gestureEnabled: false }}
        />
      </Stack>
    </OnboardingContext.Provider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
  });

  useEffect(() => {
    // The branded loader matches the launch screen exactly, so this handoff is invisible
    if (fontsLoaded) SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  if (!fontsLoaded) return <BrandedLoader />;

  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <AuthGate />
    </ClerkProvider>
  );
}
