import { useGlobalSearchParams, useSegments } from "expo-router";

/**
 * Development only: lets app/dev/[screen].tsx open a screen in one of its inner states
 * (for example sign-up at its Verify step) so it can be screenshotted. Anything opened
 * through app/dev counts as a preview, so screens skip saving. Always undefined in a release build.
 */
export function usePreview(): string | undefined {
  const { preview } = useGlobalSearchParams<{ preview?: string }>();
  const segments = useSegments();
  if (!__DEV__) return undefined;
  if (typeof preview === "string") return preview;
  return segments[0] === "dev" ? "dev" : undefined;
}
