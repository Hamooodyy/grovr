import {
  date,
  pgTable,
  uniqueIndex,
  serial,
  text,
  boolean,
  timestamp,
  index,
  integer,
  real,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// ── User profiles (onboarding data) ──

export const userProfiles = pgTable(
  "user_profiles",
  {
    id: serial("id").primaryKey(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    householdType: text("household_type"),
    cookingFrequency: text("cooking_frequency"),
    cookingTimes: text("cooking_times").array(),
    servingSize: text("serving_size"),
    onboardingDone: boolean("onboarding_done").notNull().default(false),
    // The daily push notification; only sent once the phone has also allowed notifications (push_tokens)
    notificationsEnabled: boolean("notifications_enabled").notNull().default(true),
    // From Clerk, refreshed when the app opens: invites match on email, household screens show names
    email: text("email"),
    displayName: text("display_name"),
    // Shown once on the next app open, e.g. "You're no longer in Sam's household..."
    householdNotice: text("household_notice"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_user_profiles_clerk").on(table.clerkUserId)]
);

// ── Households (the people who cook and shop together; everyone starts in a household of one) ──

export const households = pgTable("households", {
  id: serial("id").primaryKey(),
  // Null only briefly, while ownership passes on (e.g. the owner deleted their account)
  ownerProfileId: integer("owner_profile_id").references(() => userProfiles.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Who is in which household. A person is in exactly one (unique profile_id) */
export const householdMembers = pgTable(
  "household_members",
  {
    id: serial("id").primaryKey(),
    householdId: integer("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    profileId: integer("profile_id")
      .notNull()
      .unique()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'owner' | 'member'
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_household_members_household").on(table.householdId)]
);

/** Email invites. One pending invite per email per household; they expire after 30 days */
export const householdInvites = pgTable(
  "household_invites",
  {
    id: serial("id").primaryKey(),
    householdId: integer("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    invitedByProfileId: integer("invited_by_profile_id").references(() => userProfiles.id, { onDelete: "set null" }),
    email: text("email").notNull(), // lowercased
    status: text("status").notNull().default("pending"), // 'pending' | 'accepted' | 'declined' | 'cancelled'
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
    // A cancelled invite shows the invited person a "This invite was cancelled" card once
    cancelSeenAt: timestamp("cancel_seen_at", { withTimezone: true }),
  },
  (table) => [
    index("idx_household_invites_email").on(table.email),
    uniqueIndex("uq_household_invites_pending").on(table.householdId, table.email).where(sql`status = 'pending'`),
  ]
);

// ── Food preferences (likes, dislikes, restrictions) ──

export const userFoodPreferences = pgTable(
  "user_food_preferences",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    // The household this belongs to (shared by its members). Nullable until every row is tagged
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }),
    preference: text("preference").notNull(),
    type: text("type").notNull(), // 'like' | 'dislike' | 'restriction'
  },
  (table) => [index("idx_food_prefs_user").on(table.userId), index("idx_food_prefs_household").on(table.householdId)]
);

// ── Pantry items ──

export const pantryItems = pgTable(
  "pantry_items",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    // The household this belongs to (shared by its members). Nullable until every row is tagged
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    canonicalName: text("canonical_name").notNull(),
    category: text("category"), // 'fridge' | 'spice' | 'pantry'
    quantity: real("quantity"),
    unit: text("unit"), // 'g' | 'oz' | 'lbs' | 'fl oz' | 'pint' | 'gallon' | 'mL' | 'ct' | 'dozen' | 'pack' | 'bunch'
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    estimatedExpiry: timestamp("estimated_expiry", { withTimezone: true }),
    status: text("status").notNull().default("fresh"), // 'fresh' | 'use_soon' | 'urgent' | 'expired'
  },
  (table) => [index("idx_pantry_user").on(table.userId), index("idx_pantry_household").on(table.householdId)]
);

// ── Saved recipes ──

export const savedRecipes = pgTable(
  "saved_recipes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    // The household this belongs to (shared by its members). Nullable until every row is tagged
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    cookTime: text("cook_time"),
    difficulty: text("difficulty"),
    servings: integer("servings"),
    ingredients: jsonb("ingredients").notNull(), // Array<{ name, quantity, unit, inPantry }>
    instructions: jsonb("instructions").notNull(), // string[]
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    cookedAt: timestamp("cooked_at", { withTimezone: true }), // null = in cookbook, not cooked yet
    // Imported recipes: where it came from ("From @lindsay.cooks on TikTok"); null for photos, text and Grovr's own
    sourceUrl: text("source_url"),
    sourceName: text("source_name"),
    // Imported recipes: conflicts with the household's lists when it was saved. Array<DietWarning>, null = none
    dietWarnings: jsonb("diet_warnings"),
    // Saved from the import screen (photos and pasted text have no source), so it can say who imported it
    imported: boolean("imported").notNull().default(false),
  },
  (table) => [index("idx_saved_recipes_user").on(table.userId), index("idx_saved_recipes_household").on(table.householdId)]
);

// ── Recipe imports still being read (videos, in the background) ──

/**
 * A video import the server is still reading, or has read and is waiting to be checked.
 * The row goes when the recipe is saved or discarded. One running import per household.
 */
export const recipeImports = pgTable(
  "recipe_imports",
  {
    id: serial("id").primaryKey(),
    householdId: integer("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    status: text("status").notNull(), // 'reading' | 'ready' | 'failed'
    result: jsonb("result"), // the recipe, when ready
    error: text("error"), // a code the app turns into words, when failed
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_recipe_imports_household").on(table.householdId)]
);

// ── Shopping list ──

export const shoppingListItems = pgTable(
  "shopping_list_items",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    // The household this belongs to (shared by its members). Nullable until every row is tagged
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }),
    // Who put it on the list, for "Added by Sam"
    addedByProfileId: integer("added_by_profile_id").references(() => userProfiles.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    quantity: text("quantity"),
    unit: text("unit"),
    checked: boolean("checked").notNull().default(false),
    recipeTitle: text("recipe_title"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_shopping_list_user").on(table.userId), index("idx_shopping_list_household").on(table.householdId)]
);

// ── Recipe feedback ──

export const recipeFeedback = pgTable(
  "recipe_feedback",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    // The household this belongs to (shared by its members). Nullable until every row is tagged
    householdId: integer("household_id").references(() => households.id, { onDelete: "cascade" }),
    recipeTitle: text("recipe_title").notNull(),
    feedback: text("feedback").notNull(), // 'like' | 'dislike'
    reason: text("reason"), // optional "why" for dislikes, fed into the recipe prompt
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("idx_recipe_feedback_user").on(table.userId), index("idx_recipe_feedback_household").on(table.householdId)]
);

// ── Waitlist signups (marketing site) ──

export const waitlistSignups = pgTable("waitlist_signups", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ── Push notifications ──

/** One row per phone that allowed notifications; removed on sign-out or when Expo says it's gone */
export const pushTokens = pgTable(
  "push_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(), // ExponentPushToken[...]
    platform: text("platform"), // 'ios' | 'android'
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_push_tokens_user").on(table.userId)]
);

/** What the daily job sent; the unique (user, day) stops a second notification the same day */
export const notificationLog = pgTable(
  "notification_log",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => userProfiles.id, { onDelete: "cascade" }),
    sentOn: date("sent_on").notNull(), // the day in US Eastern time
    kind: text("kind").notNull(), // 'daily'
    message: text("message"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("uq_notification_log_user_day").on(table.userId, table.sentOn, table.kind)]
);
