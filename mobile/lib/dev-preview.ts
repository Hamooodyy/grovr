import { useGlobalSearchParams } from "expo-router";

/**
 * Development only: lets app/dev/[screen].tsx open a screen in one of its inner states
 * (for example sign-up at its Verify step) so it can be screenshotted. Always undefined in a release build.
 */
export function usePreview(): string | undefined {
  const { preview } = useGlobalSearchParams<{ preview?: string }>();
  return __DEV__ && typeof preview === "string" ? preview : undefined;
}
