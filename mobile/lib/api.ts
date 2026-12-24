/**
 * API client for communicating with the Grovr backend.
 *
 * All requests include the Clerk JWT for authentication.
 * The base URL points to the Next.js API routes.
 */

const API_BASE = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

/** A failed API call. Same message as before ("API 429: ..."), plus the status and the server's error code/text. */
export class ApiError extends Error {
  status: number;
  code: string | null;
  serverMessage: string | null;

  constructor(status: number, body: string) {
    super(`API ${status}: ${body}`);
    this.status = status;
    let parsed: { code?: unknown; error?: unknown } = {};
    try {
      parsed = JSON.parse(body);
    } catch { /* not JSON */ }
    this.code = typeof parsed.code === "string" ? parsed.code : null;
    this.serverMessage = typeof parsed.error === "string" ? parsed.error : null;
  }
}

export async function apiFetch<T>(
  path: string,
  token: string | null,
  options?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    const body = await res.text();
    throw new ApiError(res.status, body);
  }

  return res.json();
}

// ── Health check ──

export async function checkHealth(): Promise<{ status: string; timestamp: number }> {
  return apiFetch("/api/health", null);
}

// ── Onboarding ──

export interface OnboardingData {
  profile: {
    householdType: string | null;
    cookingFrequency: string | null;
    cookingTimes: string[] | null;
    servingSize: string | null;
    onboardingDone: boolean;
    /** The daily notification setting (older servers don't send it) */
    notificationsEnabled?: boolean;
  };
  preferences: Array<{ preference: string; type: string }>;
}

// ── Household ──

export interface HouseholdMember {
  profileId: number;
  name: string | null;
  email: string | null;
  role: "owner" | "member";
  isMe: boolean;
}

export interface HouseholdView {
  householdId: number;
  role: "owner" | "member";
  ownerFirstName: string;
  members: HouseholdMember[];
  /** Pending invites sent from this household; the sender or the owner can cancel */
  sentInvites: Array<{ id: number; email: string; sentByMe: boolean; canCancel?: boolean }>;
  /** Pending invites to me */
  invites: Array<{ id: number; fromName: string; fromFirstName: string; householdOwnerFirstName: string }>;
  /** Invites to me cancelled before I answered (shown once) */
  cancelledInvites: Array<{ id: number; fromName: string; fromFirstName: string }>;
  /** One-time message, e.g. after being removed */
  notice: string | null;
}

export const HOUSEHOLD_MAX_MEMBERS = 6;

export async function getHousehold(token: string): Promise<HouseholdView> {
  return apiFetch("/api/household", token);
}

/** Errors carry code: invalid_email | own_email | already_member | household_full | too_many_invites */
export async function sendHouseholdInvite(token: string, email: string): Promise<{ success: boolean; email: string }> {
  return apiFetch("/api/household/invites", token, { method: "POST", body: JSON.stringify({ email }) });
}

export async function cancelHouseholdInvite(token: string, id: number): Promise<{ success: boolean }> {
  return apiFetch("/api/household/invites", token, { method: "DELETE", body: JSON.stringify({ id }) });
}

export async function previewHouseholdInvite(
  token: string,
  id: number
): Promise<{ myItems: number; theirItems: number; ownerFirstName: string; blockedBy: string | null }> {
  return apiFetch("/api/household/invites/preview", token, { method: "POST", body: JSON.stringify({ id }) });
}

/** Errors carry code: in_shared_household | household_full | invite_cancelled | invite_not_found */
export async function acceptHouseholdInvite(token: string, id: number, kitchen: "combine" | "theirs"): Promise<{ success: boolean }> {
  return apiFetch("/api/household/invites/accept", token, { method: "POST", body: JSON.stringify({ id, kitchen }) });
}

export async function declineHouseholdInvite(token: string, id: number): Promise<{ success: boolean }> {
  return apiFetch("/api/household/invites/decline", token, { method: "POST", body: JSON.stringify({ id }) });
}

/** Errors carry code: owner_must_transfer | alone */
export async function leaveHousehold(token: string): Promise<{ success: boolean }> {
  return apiFetch("/api/household/leave", token, { method: "POST" });
}

export async function removeHouseholdMember(token: string, profileId: number): Promise<{ success: boolean }> {
  return apiFetch("/api/household/members/remove", token, { method: "POST", body: JSON.stringify({ profileId }) });
}

export async function makeHouseholdOwner(token: string, profileId: number): Promise<{ success: boolean }> {
  return apiFetch("/api/household/members/owner", token, { method: "POST", body: JSON.stringify({ profileId }) });
}

// ── Push notifications ──

export async function registerPushToken(token: string, pushToken: string, platform: "ios" | "android"): Promise<{ success: boolean }> {
  return apiFetch("/api/notifications/token", token, { method: "POST", body: JSON.stringify({ token: pushToken, platform }) });
}

export async function removePushToken(token: string, pushToken: string): Promise<{ success: boolean }> {
  return apiFetch("/api/notifications/token", token, { method: "DELETE", body: JSON.stringify({ token: pushToken }) });
}

/** "Not a fan of": soft dislikes, stored as preferences with this type */
export const NOT_A_FAN = "avoid";

export async function addNotAFan(token: string, names: string[]): Promise<{ added: string[] }> {
  return apiFetch("/api/user/not-a-fan", token, { method: "POST", body: JSON.stringify({ names }) });
}

export async function removeNotAFan(token: string, name: string): Promise<{ success: boolean }> {
  return apiFetch("/api/user/not-a-fan", token, { method: "DELETE", body: JSON.stringify({ name }) });
}

export async function getOnboarding(token: string): Promise<OnboardingData> {
  return apiFetch("/api/user/onboarding", token);
}

export async function updateOnboarding(
  token: string,
  data: Record<string, unknown>
): Promise<{ success: boolean }> {
  return apiFetch("/api/user/onboarding", token, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// ── Pantry ──

export interface PantryItemResponse {
  id: number;
  name: string;
  canonicalName: string;
  category: "fridge" | "spice" | "pantry";
  quantity: number | null;
  unit: string | null;
  addedAt: string;
  estimatedExpiry: string | null;
  status: "fresh" | "use_soon" | "urgent" | "expired";
  /** Set when it's stored outside the fridge but has to be kept cold (ribeye in the pantry) */
  belongsIn?: "fridge" | null;
}

export async function getPantryItems(
  token: string
): Promise<{ items: PantryItemResponse[] }> {
  return apiFetch("/api/pantry", token);
}

export async function addPantryItem(
  token: string,
  data: { name: string; category?: string; quantity: number; unit: string }
): Promise<{ item: PantryItemResponse; merged?: boolean; duplicate?: boolean; existingUnit?: string | null }> {
  return apiFetch("/api/pantry", token, {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function updatePantryItem(
  token: string,
  // stillGood: they checked and it's fine, so its "use by" date moves out
  data: { id: number; quantity?: number; unit?: string; category?: string; stillGood?: boolean }
): Promise<{ success: boolean; item?: PantryItemResponse | null }> {
  return apiFetch("/api/pantry", token, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export async function deletePantryItem(
  token: string,
  id: number,
  reason?: "used" | "expired" | "tossed"
): Promise<{ success: boolean }> {
  return apiFetch("/api/pantry", token, {
    method: "DELETE",
    body: JSON.stringify({ id, reason }),
  });
}

// ── Kitchen photo scan ──

export type ScanArea = "fridge" | "pantry" | "spice";

export interface ScannedItem {
  name: string;
  quantity: number;
  unit: string;
  category: ScanArea; // kitchen tab the AI picked
  /** About what the item is: "guess" items go in the review screen's "Take a look" section */
  confidence: "sure" | "guess";
}

export interface ScanQuota {
  limit: number | null; // null = unlimited
  used: number;
  remaining: number | null; // null = unlimited
}

/** Today's date on the phone (YYYY-MM-DD), so the daily scan limit resets at local midnight. */
export function localDateString(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export async function getScanQuota(token: string): Promise<ScanQuota> {
  return apiFetch(`/api/pantry/scan?localDate=${localDateString()}`, token);
}

/**
 * Sends one photo for analysis; the AI picks each item's kitchen tab. Nothing is saved to the kitchen.
 * Throws ApiError with code "limit_reached", "no_items" or "scan_failed".
 */
export async function scanKitchenPhoto(
  token: string,
  data: { image: string }
): Promise<{ items: ScannedItem[]; remaining: number | null }> {
  return apiFetch("/api/pantry/scan", token, {
    method: "POST",
    body: JSON.stringify({ ...data, imageType: "image/jpeg", localDate: localDateString() }),
  });
}

export async function addPantryItemsBulk(
  token: string,
  items: Array<{ name: string; quantity: number; unit: string; category?: ScanArea }>, // no category: inferred from the name
  // startPartway: their age is unknown (onboarding scan), so perishables start halfway through their shelf life
  options: { startPartway?: boolean } = {}
): Promise<{ items: PantryItemResponse[]; added: number; merged: number }> {
  return apiFetch("/api/pantry/bulk", token, {
    method: "POST",
    body: JSON.stringify({ items, startPartway: options.startPartway === true }),
  });
}

// ── Recipes ──

export interface RecipeIngredient {
  name: string;
  quantity: string;
  unit: string;
  inPantry: boolean;
}

export interface RecipeResponse {
  title: string;
  description: string;
  cookTime: string;
  difficulty: string;
  servings: number;
  ingredients: RecipeIngredient[];
  instructions: string[];
}

export interface SavedRecipeResponse extends RecipeResponse {
  id: number;
  createdAt: string;
  cookedAt: string | null;
  /** Imported recipes: where it came from (none for photos and pasted text) */
  sourceUrl?: string | null;
  sourceName?: string | null;
  /** Imported recipes: conflicts with the household's lists when it was saved */
  dietWarnings?: DietWarning[] | null;
  /** Imported recipes in a shared household: who imported it (null when it's just you, or not imported) */
  importedBy?: { name: string; you: boolean } | null;
}

// ── Recipe import ──

export interface DietWarning {
  ingredient: string;
  /** The household's entry it breaks, as they wrote it ("Shellfish", "Vegetarian") */
  label: string;
  list: "never-eat" | "restriction";
}

export interface ImportedIngredient {
  name: string;
  quantity: string;
  unit: string;
  /** Guessed (common with videos): marked for checking on the review screen, dropped on save */
  estimated: boolean;
}

export interface ImportedRecipe extends Omit<RecipeResponse, "ingredients"> {
  ingredients: ImportedIngredient[];
}

export interface ImportCredit {
  url: string;
  name: string;
}

export type ImportResult =
  | { status: "ready"; recipe: ImportedRecipe; credit: ImportCredit | null; warnings: DietWarning[]; recipeCount: number; remaining: number | null }
  | { status: "needs_video"; platform: "tiktok" | "instagram"; credit: ImportCredit | null }
  | { status: "not_recipe" }
  | { status: "unreachable" };

export interface ImportQuota {
  import: ScanQuota;
  importVideo: ScanQuota;
}

export async function getImportQuota(token: string): Promise<ImportQuota> {
  return apiFetch(`/api/recipes/import?localDate=${localDateString()}`, token);
}

/**
 * Reads a pasted link or recipe text, or a photo (base64 JPEG), into a recipe to check.
 * Nothing is saved. Throws ApiError with code "limit_reached", "too_fast" or "import_failed".
 */
export async function importRecipe(
  token: string,
  input: { kind: "paste"; text: string } | { kind: "photo"; image: string }
): Promise<ImportResult> {
  const body = input.kind === "photo" ? { ...input, imageType: "image/jpeg" } : input;
  return apiFetch("/api/recipes/import", token, {
    method: "POST",
    body: JSON.stringify({ ...body, localDate: localDateString() }),
  });
}

// ── Video imports (read in the background) ──

export type VideoImport =
  | { id: number; status: "reading" }
  | { id: number; status: "ready"; recipe: ImportedRecipe; warnings: DietWarning[]; recipeCount: number; credit: null }
  | { id: number; status: "failed"; error: "not_recipe" | "too_long" | "failed" };

/** The household's video import, if any: for the Cookbook card */
export async function getVideoImport(token: string): Promise<VideoImport | null> {
  return (await apiFetch<{ import: VideoImport | null }>("/api/recipes/import/video", token)).import;
}

/**
 * Claims one of today's video imports and returns where to upload the video.
 * Throws ApiError with code "too_long", "busy", "limit_reached" or "too_fast".
 */
export async function startVideoImport(
  token: string,
  data: { durationSeconds: number; contentType: string }
): Promise<{ importId: number; uploadUrl: string; uploadHeaders: Record<string, string> }> {
  return apiFetch("/api/recipes/import/video", token, {
    method: "POST",
    body: JSON.stringify({ ...data, localDate: localDateString() }),
  });
}

/** Uploads the video file straight to storage (not through Grovr's server, which can't take big files). */
export async function uploadVideo(uploadUrl: string, headers: Record<string, string>, fileUri: string): Promise<void> {
  const file = await (await fetch(fileUri)).blob();
  const res = await fetch(uploadUrl, { method: "PUT", headers, body: file });
  if (!res.ok) throw new ApiError(res.status, await res.text());
}

/** The upload finished: the server starts reading the video in the background */
export async function readVideoImport(token: string, importId: number): Promise<void> {
  await apiFetch(`/api/recipes/import/video/${importId}`, token, { method: "POST" });
}

/** Saved, discarded, or a failure they've seen: the Cookbook card goes */
export async function removeVideoImport(token: string, importId: number): Promise<void> {
  await apiFetch(`/api/recipes/import/video/${importId}`, token, { method: "DELETE" });
}

/** Saves a checked import. The server works out the diet warnings from the recipe as saved. */
export async function saveImportedRecipe(
  token: string,
  recipe: ImportedRecipe,
  credit: ImportCredit | null
): Promise<{ recipe: SavedRecipeResponse }> {
  return apiFetch("/api/recipes/save", token, {
    method: "POST",
    body: JSON.stringify({
      ...recipe,
      // The estimated mark is only for checking; it isn't kept
      ingredients: recipe.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit, inPantry: false })),
      imported: true,
      sourceUrl: credit?.url ?? null,
      sourceName: credit?.name ?? null,
    }),
  });
}

export async function suggestRecipes(
  token: string,
  options?: { count?: number; exclude?: string[]; ingredient?: string }
): Promise<{ recipes: RecipeResponse[] }> {
  const localHour = new Date().getHours();
  return apiFetch("/api/recipes/suggest", token, {
    method: "POST",
    body: JSON.stringify({ ...options, localHour, localDate: localDateString() }),
  });
}

// ── Recipe chat ──

/** A chat recipe card: same as a recipe, but steps load when it's opened. */
export type ChatRecipe = Omit<RecipeResponse, "instructions"> & { instructions?: string[] };

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
  /** For assistant turns: recipes shown, so follow-ups like "the first one but spicier" work */
  recipes?: ChatRecipe[];
}

/**
 * Sends the conversation so far; returns the assistant's reply and up to 3 recipes.
 * Throws ApiError with code "limit_reached" or "chat_failed".
 */
export async function sendRecipeChat(
  token: string,
  turns: ChatTurn[]
): Promise<{ reply: string; recipes: ChatRecipe[]; remaining: number | null }> {
  const messages = turns.map((t) => ({
    role: t.role,
    content: t.content,
    recipes: t.recipes?.map((r) => ({ title: r.title, ingredients: r.ingredients.map((i) => i.name) })),
  }));
  return apiFetch("/api/recipes/chat", token, {
    method: "POST",
    body: JSON.stringify({ messages, localHour: new Date().getHours(), localDate: localDateString() }),
  });
}

export async function getChatQuota(token: string): Promise<ScanQuota> {
  return apiFetch(`/api/recipes/chat?localDate=${localDateString()}`, token);
}

/** Step-by-step instructions for a chat recipe, fetched when it's opened. */
export async function getRecipeSteps(
  token: string,
  recipe: ChatRecipe
): Promise<{ instructions: string[] }> {
  return apiFetch("/api/recipes/details", token, {
    method: "POST",
    body: JSON.stringify({ recipe, localDate: localDateString() }),
  });
}

export async function getSavedRecipes(
  token: string
): Promise<{ recipes: SavedRecipeResponse[] }> {
  return apiFetch("/api/recipes/save", token);
}

export async function saveRecipe(
  token: string,
  recipe: RecipeResponse,
  options?: { cooked?: boolean }
): Promise<{ recipe: SavedRecipeResponse }> {
  return apiFetch("/api/recipes/save", token, {
    method: "POST",
    body: JSON.stringify({ ...recipe, cooked: options?.cooked }),
  });
}

export async function markRecipeCooked(
  token: string,
  id: number
): Promise<{ success: boolean }> {
  return apiFetch("/api/recipes/save", token, {
    method: "PATCH",
    body: JSON.stringify({ id }),
  });
}

export async function deleteSavedRecipe(
  token: string,
  id: number
): Promise<{ success: boolean }> {
  return apiFetch("/api/recipes/save", token, {
    method: "DELETE",
    body: JSON.stringify({ id }),
  });
}

// ── Recipe feedback ──

export interface FeedbackItem {
  id: number;
  recipeTitle: string;
  feedback: "like" | "dislike" | "neutral"; // neutral = cooked, rating skipped
  reason: string | null;
}

export async function getRecipeFeedback(
  token: string
): Promise<{ feedback: FeedbackItem[] }> {
  return apiFetch("/api/recipes/feedback", token);
}

/**
 * mode "toggle" (thumbs): sending the same feedback again removes it.
 * mode "set" (after cooking): always saves it. "neutral" never overwrites an existing like/dislike.
 */
export async function submitRecipeFeedback(
  token: string,
  recipeTitle: string,
  feedback: "like" | "dislike" | "neutral",
  reason?: string,
  mode: "toggle" | "set" = "toggle"
): Promise<{ created?: boolean; updated?: boolean; removed?: boolean; unchanged?: boolean; feedback?: string }> {
  return apiFetch("/api/recipes/feedback", token, {
    method: "POST",
    body: JSON.stringify({ recipeTitle, feedback, reason, mode }),
  });
}

// ── Cook mode chat ──

export interface CookSwap {
  from: string; // recipe ingredient being replaced
  replacements: Array<{ name: string; quantity: string; unit: string }>;
}

/** One question during Cook mode. Throws ApiError with code "limit_reached" or "chat_failed". */
export async function askCookChat(
  token: string,
  data: {
    recipe: { title: string; servings: number; ingredients: RecipeIngredient[]; instructions: string[] };
    stepIndex: number;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
  }
): Promise<{ reply: string; swap: CookSwap | null }> {
  return apiFetch("/api/recipes/cook-chat", token, {
    method: "POST",
    body: JSON.stringify({ ...data, localDate: localDateString() }),
  });
}

// ── Pantry deduct ──

export async function deductPantryItems(
  token: string,
  ingredients: RecipeIngredient[]
): Promise<{ deducted: string[]; removed: string[] }> {
  return apiFetch("/api/pantry/deduct", token, {
    method: "POST",
    body: JSON.stringify({ ingredients }),
  });
}

// ── Shopping list ──

export interface ShoppingListItem {
  id: number;
  name: string;
  quantity: string | null;
  unit: string | null;
  checked: boolean;
  recipeTitle: string | null;
  createdAt: string;
  /** Who put it on the list (shared households show "Added by Sam") */
  addedByProfileId?: number | null;
}

export async function getShoppingList(
  token: string
): Promise<{ items: ShoppingListItem[] }> {
  return apiFetch("/api/shopping-list", token);
}

export async function addToShoppingList(
  token: string,
  items: Array<{ name: string; quantity?: string; unit?: string; recipeTitle?: string }>
): Promise<{ items: ShoppingListItem[] }> {
  return apiFetch("/api/shopping-list", token, {
    method: "POST",
    body: JSON.stringify({ items }),
  });
}

export async function toggleShoppingItem(
  token: string,
  id: number,
  checked: boolean
): Promise<{ success: boolean }> {
  return apiFetch("/api/shopping-list", token, {
    method: "PATCH",
    body: JSON.stringify({ id, checked }),
  });
}

export async function deleteShoppingItem(
  token: string,
  id: number
): Promise<{ success: boolean }> {
  return apiFetch("/api/shopping-list", token, {
    method: "DELETE",
    body: JSON.stringify({ id }),
  });
}

export async function clearCheckedItems(
  token: string
): Promise<{ success: boolean }> {
  return apiFetch("/api/shopping-list", token, {
    method: "DELETE",
    body: JSON.stringify({ clearChecked: true }),
  });
}

// ── Account ──

export async function deleteAccount(
  token: string
): Promise<{ success: boolean }> {
  return apiFetch("/api/user/delete", token, {
    method: "DELETE",
  });
}
