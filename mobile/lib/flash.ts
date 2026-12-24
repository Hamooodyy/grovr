/**
 * One-time message handed from one screen to the next, e.g. the scan screen
 * telling the Kitchen tab "Added 14 items" after it closes.
 */

export interface Flash {
  message: string;
  area?: "fridge" | "pantry" | "spice"; // Kitchen tab to switch to (the Cook tab ignores it)
}

let pending: Flash | null = null;

export function setFlash(flash: Flash): void {
  pending = flash;
}

/** Returns the pending message (if any) and clears it so it only shows once. */
export function takeFlash(): Flash | null {
  const flash = pending;
  pending = null;
  return flash;
}
