/**
 * The recipe currently being cooked. Lives outside any screen so progress and
 * timers survive leaving Cook mode (the "Continue cooking" bar picks it back up).
 * Kept in memory only for v1: fully closing the app ends the session.
 */

import { useSyncExternalStore } from "react";
import * as Haptics from "expo-haptics";
import { Alert } from "react-native";
import type { CookSwap, RecipeIngredient, RecipeResponse } from "./api";

export interface CookTimer {
  id: string;
  label: string; // where it came from, e.g. "Step 2"
  totalSeconds: number;
  endsAt: number; // ms timestamp
  done: boolean;
}

export interface CookMessage {
  role: "user" | "assistant";
  content: string;
  swap?: CookSwap | null;
  swapApplied?: boolean;
}

export interface CookSession {
  /** The recipe as saved/opened, before any changes */
  original: RecipeResponse;
  /** Cookbook id, when cooking a saved recipe */
  savedId?: number;
  /** Ingredients after any swaps (amounts for the original servings) */
  ingredients: RecipeIngredient[];
  swaps: CookSwap[];
  servings: number;
  phase: "prep" | "steps" | "finish";
  step: number;
  timers: CookTimer[];
  messages: CookMessage[];
}

let session: CookSession | null = null;
const listeners = new Set<() => void>();
let ticker: ReturnType<typeof setInterval> | null = null;

function emit() {
  listeners.forEach((l) => l());
}

/** While any timer runs, re-render subscribers every second and buzz when one finishes. */
function syncTicker() {
  const running = session?.timers.some((t) => !t.done) ?? false;
  if (running && !ticker) {
    ticker = setInterval(() => {
      if (!session) return;
      const now = Date.now();
      let finished = false;
      const timers = session.timers.map((t) => {
        if (!t.done && t.endsAt <= now) {
          finished = true;
          return { ...t, done: true };
        }
        return t;
      });
      if (finished) {
        session = { ...session, timers };
        // Warning, not Success: a finished timer is the one thing allowed to nag
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      emit();
      syncTicker();
    }, 1000);
  } else if (!running && ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

export function getCookSession(): CookSession | null {
  return session;
}

export function startCook(recipe: RecipeResponse, savedId?: number): void {
  session = {
    original: recipe,
    savedId,
    ingredients: recipe.ingredients,
    swaps: [],
    servings: recipe.servings || 2,
    phase: "prep",
    step: 0,
    timers: [],
    messages: [],
  };
  syncTicker();
  emit();
}

/**
 * "Let's cook": starts Cook mode for this recipe, or picks up where they left off if
 * they're already cooking it. Asks first before replacing a different recipe mid-cook.
 * `open` navigates to the Cook mode screen.
 */
export function requestCook(recipe: RecipeResponse, savedId: number | undefined, open: () => void): void {
  const current = session;
  if (current && current.original.title === recipe.title) {
    open();
    return;
  }
  const begin = () => {
    startCook(recipe, savedId);
    open();
  };
  if (current) {
    Alert.alert(
      "Switch recipes?",
      `You're partway through ${current.original.title}. Starting this one will clear that progress.`,
      [
        { text: "Keep cooking that", style: "cancel" },
        { text: "Start this one", onPress: begin },
      ]
    );
    return;
  }
  begin();
}

export function updateCook(change: Partial<CookSession> | ((s: CookSession) => Partial<CookSession>)): void {
  if (!session) return;
  const partial = typeof change === "function" ? change(session) : change;
  session = { ...session, ...partial };
  syncTicker();
  emit();
}

export function endCook(): void {
  session = null;
  syncTicker();
  emit();
}

export function startTimer(label: string, totalSeconds: number): void {
  updateCook((s) => ({
    timers: [
      ...s.timers,
      { id: `${Date.now()}`, label, totalSeconds, endsAt: Date.now() + totalSeconds * 1000, done: false },
    ],
  }));
}

export function removeTimer(id: string): void {
  updateCook((s) => ({ timers: s.timers.filter((t) => t.id !== id) }));
}

/** Replaces one ingredient with the swap's replacement(s) for this cook. */
export function applySwap(swap: CookSwap): void {
  updateCook((s) => {
    const index = s.ingredients.findIndex((i) => i.name.toLowerCase() === swap.from.toLowerCase());
    if (index < 0) return {};
    const replacements: RecipeIngredient[] = swap.replacements.map((r) => ({ ...r, inPantry: true }));
    const ingredients = [...s.ingredients.slice(0, index), ...replacements, ...s.ingredients.slice(index + 1)];
    return { ingredients, swaps: [...s.swaps, swap] };
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The current cook session; re-renders when it changes (and every second while timers run). */
export function useCookSession(): CookSession | null {
  return useSyncExternalStore(subscribe, getCookSession, getCookSession);
}
