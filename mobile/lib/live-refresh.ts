import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";

/** How often an open shared screen checks for changes others made */
const EVERY_MS = 10_000;

/**
 * Keeps a shared screen (My list, My kitchen) current while it's open: refreshes every 10 seconds
 * while the screen is focused and the app is in front, and right away when the app comes back.
 * `paused` skips a tick (e.g. a sheet is open or rows are animating out) so nothing jumps mid-edit.
 * Returns pull-to-refresh state for the list.
 */
export function useLiveRefresh(refresh: () => Promise<void> | void, paused: boolean) {
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      const tick = () => {
        if (!pausedRef.current && AppState.currentState === "active") refreshRef.current();
      };
      const timer = setInterval(tick, EVERY_MS);
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") tick();
      });
      return () => {
        clearInterval(timer);
        sub.remove();
      };
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshRef.current();
    } finally {
      setRefreshing(false);
    }
  }, []);

  return { refreshing, onRefresh };
}

