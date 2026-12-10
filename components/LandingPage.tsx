"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import GrovrLogo from "@/components/GrovrLogo";

const SUBHEADLINE =
  "Notes and recipe apps make you start from scratch. Grovr starts from your kitchen.";

const STEPS: { title: string; desc: string; image: string; alt: string; video?: string }[] = [
  {
    title: "Tell Grovr what you have",
    desc: "Add ingredients to your pantry, or simply scan your kitchen. Grovr tracks freshness so you don't have to.",
    image: "/steps/scan.png",
    video: "/steps/scan.mp4",
    alt: "Grovr scanning a photo of a fridge and adding the ingredients it finds to your kitchen",
  },
  {
    title: "Get personalized recipes",
    desc: "Grovr recommends meals based on what's in your pantry, your preferences, and what needs to be used up.",
    image: "/steps/home.png",
    video: "/steps/recipes.mp4",
    alt: "Grovr suggesting a recipe from your pantry, then guiding you through cooking it step by step",
  },
  {
    title: "Build your shopping list",
    desc: "Missing a few ingredients? One tap adds them to your shopping list.",
    image: "/steps/list.png",
    alt: "Grovr's My list screen, with missing ingredients grouped by recipe",
  },
];

// Screenshot size in public/steps (iPhone screen, scaled down)
const SHOT_WIDTH = 599;
const SHOT_HEIGHT = 1298;

/* Styles follow DESIGN.md: role colors, the Instrument Sans type scale,
   the 4-point space scale, hairlines instead of boxes, and lipped buttons. */
const css = `
  .lp { min-height: 100vh; background: var(--page); color: var(--ink); font-family: var(--font-instrument), sans-serif; }

  /* Type */
  .t-hero { font-size: 48px; line-height: 50px; font-weight: 500; letter-spacing: -1.6px; }
  .t-title { font-size: 28px; line-height: 34px; font-weight: 500; letter-spacing: -0.5px; }
  .t-heading { font-size: 20px; line-height: 26px; font-weight: 600; }
  .t-body { font-size: 16px; line-height: 24px; font-weight: 400; }
  .t-small { font-size: 15px; line-height: 21px; font-weight: 400; }
  .t-small-strong { font-size: 15px; line-height: 21px; font-weight: 600; }
  .t-muted { color: var(--muted); }

  /* Layout */
  .lp-wrap { max-width: 1040px; margin: 0 auto; padding: 0 24px; }
  .lp-nav {
    position: sticky; top: 0; z-index: 10; background: var(--page);
    border-bottom: 1px solid var(--line);
  }
  .lp-nav-inner { display: flex; align-items: center; justify-content: space-between; height: 72px; }
  .lp-hero {
    display: flex; flex-direction: column; align-items: center; text-align: center;
    padding: 96px 24px; max-width: 760px; margin: 0 auto;
  }
  .lp-section { padding-top: 48px; padding-bottom: 48px; }
  .lp-steps { list-style: none; margin: 32px 0 0; padding: 0; display: grid; grid-template-columns: 1fr; gap: 56px; }
  .lp-step { display: flex; flex-direction: column; }
  /* Generic phone frame drawn in CSS: bezel, rounded screen, island, side buttons */
  .lp-phone {
    position: relative; width: 100%; max-width: 280px; margin: 0 auto 24px; padding: 9px;
    border-radius: 48px; background: #1c1c1e;
    box-shadow: inset 0 0 0 1px #3a3a3c, 0 28px 48px -28px rgba(31, 42, 34, 0.45);
  }
  .lp-phone::before, .lp-phone::after {
    content: ""; position: absolute; width: 3px; border-radius: 2px; background: #2c2c2e;
  }
  /* Volume buttons on the left (second one via box-shadow), power button on the right */
  .lp-phone::before { left: -3px; top: 130px; height: 52px; box-shadow: 0 64px 0 #2c2c2e; }
  .lp-phone::after { right: -3px; top: 165px; height: 84px; }
  .lp-phone-screen {
    position: relative; overflow: hidden; border-radius: 39px;
    aspect-ratio: ${SHOT_WIDTH} / ${SHOT_HEIGHT}; background: var(--paper);
  }
  .lp-phone-media { display: block; width: 100%; height: 100%; object-fit: cover; }
  .lp-phone-island {
    position: absolute; top: 7px; left: 50%; transform: translateX(-50%); z-index: 1;
    width: 32%; aspect-ratio: 126 / 37; border-radius: 999px; background: #000;
  }
  .lp-step-num { color: var(--green); }
  .lp-footer { border-top: 1px solid var(--line); padding: 32px 0 48px; }
  .lp-footer-inner { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 24px; }
  .lp-link { color: var(--muted); text-decoration: underline; text-underline-offset: 3px; }

  /* Buttons: fill or border, a darker lip that presses down 2 */
  .btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    min-height: 54px; padding: 8px 20px; border-radius: 12px; border: 1px solid;
    font: inherit; font-size: 16px; line-height: 22px; font-weight: 600; cursor: pointer;
    transition: transform 90ms ease, background-color 90ms ease, border-bottom-width 90ms ease;
  }
  .btn--compact { min-height: 44px; padding: 8px 14px; font-size: 15px; line-height: 21px; }
  .btn--primary { background: var(--green); color: var(--page); border-color: var(--green); border-bottom: 3px solid var(--green-pressed); }
  .btn--primary:active:not(:disabled) { background: var(--green-pressed); border-bottom-width: 1px; transform: translateY(2px); }
  .btn--secondary { background: var(--paper); color: var(--ink); border-color: var(--outline); border-bottom: 3px solid var(--outline); }
  .btn--secondary:active:not(:disabled) { background: var(--sand); border-bottom-width: 1px; transform: translateY(2px); }
  .btn:disabled { opacity: 0.45; cursor: default; }
  .btn:focus-visible, .lp-input:focus-visible, .lp-link:focus-visible { outline: 2px solid var(--green); outline-offset: 2px; }

  /* Input */
  .lp-input {
    height: 52px; padding: 0 16px; border-radius: 12px; border: 1px solid var(--outline);
    background: var(--paper); color: var(--ink); font: inherit; font-size: 16px; width: 100%;
  }
  .lp-input::placeholder { color: var(--muted); }
  .lp-input:focus { border-color: var(--green); outline: none; }
  .lp-form { width: 100%; max-width: 440px; margin-top: 32px; text-align: left; }
  .lp-form-row { display: flex; gap: 8px; margin-top: 8px; }
  .lp-form-row .btn { flex-shrink: 0; }

  @media (min-width: 800px) {
    .t-hero { font-size: 64px; line-height: 66px; letter-spacing: -2px; }
    .lp-hero { padding: 128px 24px 96px; }
    .lp-steps { grid-template-columns: repeat(3, 1fr); gap: 32px; }
  }
  @media (max-width: 480px) {
    .lp-form-row { flex-direction: column; }
  }
  @media (prefers-reduced-motion: reduce) {
    .btn { transition: none; }
  }
`;

export default function LandingPage() {
  function scrollToWaitlist() {
    const el = document.getElementById("waitlist");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    document.getElementById("waitlist-email")?.focus({ preventScroll: true });
  }

  return (
    <>
      <style>{css}</style>
      <div className="lp">
        {/* ── Nav ── */}
        <nav className="lp-nav">
          <div className="lp-wrap lp-nav-inner">
            <a href="#" className="t-heading" style={{ color: "var(--ink)", textDecoration: "none" }}>
              Grovr
            </a>
            <button type="button" className="btn btn--secondary btn--compact" onClick={scrollToWaitlist}>
              Join the waitlist
            </button>
          </div>
        </nav>

        {/* ── Hero ── */}
        <section className="lp-hero">
          <div style={{ marginBottom: 48 }}>
            <GrovrLogo size={112} />
          </div>
          <h1 className="t-hero" style={{ margin: 0 }}>
            Cook from what you already have. Pick up only what&apos;s missing.
          </h1>
          <p className="t-body t-muted" style={{ margin: "16px 0 0", maxWidth: 480 }}>
            {SUBHEADLINE}
          </p>
          <div id="waitlist" style={{ width: "100%", display: "flex", justifyContent: "center" }}>
            <WaitlistForm />
          </div>
        </section>

        {/* ── How it works ── */}
        <section id="how-it-works" className="lp-section lp-wrap" style={{ paddingBottom: 96 }}>
          <h2 className="t-title" style={{ margin: 0 }}>
            Three steps to smarter cooking
          </h2>
          <ol className="lp-steps">
            {STEPS.map((step, i) => (
              <li key={step.title} className="lp-step">
                <PhoneFrame>
                  {step.video ? (
                    <StepVideo src={step.video} poster={step.image} label={step.alt} />
                  ) : (
                    <Image
                      src={step.image}
                      alt={step.alt}
                      width={SHOT_WIDTH}
                      height={SHOT_HEIGHT}
                      sizes="262px"
                      className="lp-phone-media"
                    />
                  )}
                </PhoneFrame>
                <span className="t-title lp-step-num" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="t-heading" style={{ margin: "4px 0 0" }}>
                  {step.title}
                </h3>
                <p className="t-body t-muted" style={{ margin: "4px 0 0" }}>
                  {step.desc}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Footer ── */}
        <footer className="lp-footer">
          <div className="lp-wrap lp-footer-inner">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/mark.svg" alt="" width={32} height={32} />
              <div>
                <div className="t-heading">Grovr</div>
                <div className="t-small t-muted">Dinner starts in your kitchen.</div>
              </div>
            </div>
            <div style={{ display: "flex", gap: 24 }}>
              <a href="/privacy" className="t-small lp-link">
                Privacy
              </a>
              <a href="#" className="t-small lp-link">
                Terms
              </a>
              <a href="#" className="t-small lp-link">
                Help
              </a>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}

function WaitlistForm() {
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus("loading");
    setError("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, company }),
      });
      const data: { error?: string } = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        setStatus("error");
        return;
      }
      setStatus("done");
    } catch {
      setError("Something went wrong. Please try again.");
      setStatus("error");
    }
  }

  if (status === "done") {
    return (
      <div style={{ marginTop: 32, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div role="status" style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <CheckIcon />
          <span className="t-body">You&apos;re on the list. We&apos;ll email you when Grovr is ready.</span>
        </div>
        <ShareCta />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="lp-form" noValidate>
      <label htmlFor="waitlist-email" className="t-small-strong">
        Email
      </label>
      <div className="lp-form-row">
        <input
          id="waitlist-email"
          type="email"
          required
          autoComplete="email"
          placeholder="maya@example.com"
          className="lp-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={status === "error"}
          aria-describedby={status === "error" ? "waitlist-error" : undefined}
        />
        {/* Honeypot: hidden from people, bots fill it in */}
        <input
          type="text"
          name="company"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          style={{ position: "absolute", left: -9999, width: 1, height: 1, opacity: 0 }}
        />
        <button type="submit" className="btn btn--primary" disabled={status === "loading"}>
          {status === "loading" ? "Joining..." : "Join the waitlist"}
        </button>
      </div>
      {status === "error" && (
        <p id="waitlist-error" role="alert" className="t-small" style={{ color: "var(--clay)", margin: "8px 0 0" }}>
          {error}
        </p>
      )}
    </form>
  );
}

/* Looping app demo. Starts playing only if the visitor hasn't asked for
   reduced motion; otherwise the poster screenshot stays put. */
function StepVideo({ src, poster, label }: { src: string; poster: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    video.play().catch(() => {
      // Autoplay blocked (e.g. low-power mode): the poster stays visible.
    });
  }, []);

  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      width={SHOT_WIDTH}
      height={SHOT_HEIGHT}
      muted
      loop
      playsInline
      preload="metadata"
      aria-label={label}
      className="lp-phone-media"
    />
  );
}

const SHARE_URL = "https://grovr.app/?ref=share";
const SHARE_TEXT =
  "I just joined the waitlist for Grovr. It tells you what to cook from what's already in your kitchen:";

/* After signing up: nudge people to pass Grovr on. Uses the device's share
   sheet where there is one (phones, Safari), otherwise copies the link. */
function ShareCta() {
  const [copied, setCopied] = useState(false);

  async function handleShare() {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Grovr", text: SHARE_TEXT, url: SHARE_URL });
      } catch {
        // Closing the share sheet throws; nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${SHARE_TEXT} ${SHARE_URL}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: leave the button as is.
    }
  }

  return (
    <div style={{ marginTop: 32, paddingTop: 24, borderTop: "1px solid var(--line)", maxWidth: 440, width: "100%" }}>
      <p className="t-heading" style={{ margin: 0, textWrap: "balance" }}>
        Know someone who&apos;s always asking &ldquo;what&apos;s for dinner?&rdquo;
      </p>
      <p className="t-body t-muted" style={{ margin: "4px 0 0", textWrap: "balance" }}>
        Send them Grovr, so they can cook from what they already have.
      </p>
      <button type="button" className="btn btn--secondary" style={{ marginTop: 16 }} onClick={handleShare}>
        {copied ? "Link copied" : "Share Grovr"}
      </button>
      <span role="status" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        {copied ? "Link copied to clipboard" : ""}
      </span>
    </div>
  );
}

function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="lp-phone">
      <div className="lp-phone-screen">
        <span className="lp-phone-island" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" stroke="var(--sage)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
