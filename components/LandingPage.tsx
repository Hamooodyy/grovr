"use client";

import { useState } from "react";

const SUBHEADLINE =
  "Notes and recipe apps make you start from scratch. Grovr starts from your kitchen.";

const STEPS: { title: string; desc: string }[] = [
  {
    title: "Tell Grovr what you have",
    desc: "Add ingredients to your pantry, or simply scan your kitchen. Grovr tracks freshness so you don't have to.",
  },
  {
    title: "Get personalized recipes",
    desc: "Grovr recommends meals based on what's in your pantry, your preferences, and what needs to be used up.",
  },
  {
    title: "Build your shopping list",
    desc: "Missing a few ingredients? One tap adds them to your shopping list.",
  },
];

const FEATURES: { title: string; desc: string }[] = [
  {
    title: "Personalized recipes",
    desc: "Recommendations based on your pantry, your preferences, and what needs to be used soon.",
  },
  {
    title: "Shopping lists",
    desc: "One tap to add missing ingredients from any recipe to your grocery list.",
  },
  {
    title: "Smart pantry",
    desc: "Track what you have. See what's fresh, what's expiring, and what you're running low on.",
  },
];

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
  .lp-rows { list-style: none; margin: 12px 0 0; padding: 0; border-top: 1px solid var(--line); }
  .lp-row { display: grid; grid-template-columns: 48px 1fr; gap: 16px; align-content: start; padding: 24px 0; border-bottom: 1px solid var(--line); }
  .lp-row--plain { grid-template-columns: 1fr; gap: 4px; }
  .lp-row-num { color: var(--green); }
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
    .lp-cols { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; border-top: 1px solid var(--line); }
    .lp-cols .lp-row { border-bottom: none; }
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={112} height={112} style={{ marginBottom: 48 }} />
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
        <section id="how-it-works" className="lp-section lp-wrap">
          <h2 className="t-title" style={{ margin: 0 }}>
            Three steps to smarter cooking
          </h2>
          <ol className="lp-rows">
            {STEPS.map((step, i) => (
              <li key={step.title} className="lp-row">
                <span className="t-title lp-row-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3 className="t-heading" style={{ margin: 0 }}>
                    {step.title}
                  </h3>
                  <p className="t-body t-muted" style={{ margin: "4px 0 0" }}>
                    {step.desc}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ── Features ── */}
        <section className="lp-section lp-wrap" style={{ paddingBottom: 96 }}>
          <h2 className="t-title" style={{ margin: 0 }}>
            Everything you need. Nothing you don&apos;t.
          </h2>
          <ul className="lp-rows lp-cols">
            {FEATURES.map((f) => (
              <li key={f.title} className="lp-row lp-row--plain">
                <h3 className="t-heading" style={{ margin: 0 }}>
                  {f.title}
                </h3>
                <p className="t-body t-muted" style={{ margin: 0 }}>
                  {f.desc}
                </p>
              </li>
            ))}
          </ul>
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
      <div
        role="status"
        style={{ marginTop: 32, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}
      >
        <CheckIcon />
        <span className="t-body">You&apos;re on the list. We&apos;ll email you when Grovr is ready.</span>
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

function CheckIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" stroke="var(--sage)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
