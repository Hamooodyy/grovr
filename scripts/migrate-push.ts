/**
 * Adds the push notification tables and setting. Safe to run more than once (IF NOT EXISTS).
 * Not drizzle-kit push: that would also try to drop the legacy user_profiles.preferred_store column.
 *
 * Prints the database host first. Runs against whatever POSTGRES_URL points at:
 *   npx tsx --tsconfig tsconfig.json --env-file=.env.local scripts/migrate-push.ts
 * Production needs Ahmad's OK, and has to run BEFORE the server code that reads these columns deploys.
 */

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

async function main() {
  console.log("database:", new URL(process.env.POSTGRES_URL!).host.split(".")[0]);
  await db.execute(sql`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS notifications_enabled boolean NOT NULL DEFAULT true`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS push_tokens (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
      token text NOT NULL UNIQUE,
      platform text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens (user_id)`);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS notification_log (
      id serial PRIMARY KEY,
      user_id integer NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
      sent_on date NOT NULL,
      kind text NOT NULL,
      message text,
      created_at timestamptz NOT NULL DEFAULT now()
    )`);
  await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS uq_notification_log_user_day ON notification_log (user_id, sent_on, kind)`);
  console.log("done");
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
