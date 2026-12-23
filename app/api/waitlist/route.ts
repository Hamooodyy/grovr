import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { waitlistSignups } from "@/lib/db/schema";
import { clientIp } from "@/lib/daily-limit";
import { kvIncr } from "@/lib/kv";

// Per IP: enough for a typo or two, not for filling the table with fake emails
const MAX_PER_WINDOW = 5;
const WINDOW_SECONDS = 10 * 60;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  let body: { email?: unknown; company?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // If the cache is down, kvIncr returns null and the signup goes through (it's only a spam guard)
  const ip = clientIp(request) ?? "unknown";
  const window = Math.floor(Date.now() / (WINDOW_SECONDS * 1000));
  const count = await kvIncr(`waitlist:ip:${ip}:${window}`, WINDOW_SECONDS);
  if (count !== null && count > MAX_PER_WINDOW) {
    return NextResponse.json({ error: "Too many tries. Please wait a few minutes." }, { status: 429 });
  }

  // Honeypot: real users never see or fill the "company" field.
  if (typeof body.company === "string" && body.company.length > 0) {
    return NextResponse.json({ ok: true });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  try {
    await db.insert(waitlistSignups).values({ email }).onConflictDoNothing();
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Waitlist signup failed:", err);
    return NextResponse.json(
      { error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
