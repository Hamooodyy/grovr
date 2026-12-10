import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy · Grovr",
};

const CONTACT_EMAIL = "ahmadnayfeh092@gmail.com";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12 text-neutral-800">
      <h1 className="text-3xl font-bold mb-2">Privacy Policy</h1>
      <p className="text-sm text-neutral-500 mb-8">Effective October 13, 2026 · Updated December 8, 2026</p>

      <section className="space-y-4 mb-8">
        <p>
          Grovr helps you keep track of what&apos;s in your kitchen and suggests recipes based on
          it. This policy explains what information the Grovr app collects, how it&apos;s used, and
          the choices you have.
        </p>
      </section>

      <h2 className="text-xl font-semibold mb-3">Information we collect</h2>
      <ul className="list-disc pl-6 space-y-2 mb-8">
        <li>
          <strong>Account information:</strong> your name and email address, used to create and
          sign in to your account.
        </li>
        <li>
          <strong>Preferences:</strong> answers you give during onboarding, such as household size,
          how often you cook, preferred cooking time, favorite cuisines, foods you dislike, and
          dietary restrictions.
        </li>
        <li>
          <strong>Kitchen and list data:</strong> items you add to your kitchen, your shopping list,
          recipes you save, and feedback you give on recipes (including any reasons you provide).
        </li>
        <li>
          <strong>Kitchen photos (optional):</strong> if you choose to scan your fridge, pantry, or
          spice rack, the photo you take or pick is sent to our servers and to OpenAI to identify the
          ingredients in it. We do not store your photos: each one is discarded as soon as it has
          been analyzed. Only the items you confirm are saved to your kitchen.
        </li>
      </ul>
      <p className="mb-8">
        We do not collect your location, contacts, or payment information. Grovr only uses your
        camera or photo library when you choose to scan your kitchen. We do not use advertising or
        third-party analytics tracking in the app.
      </p>

      <h2 className="text-xl font-semibold mb-3">How we use your information</h2>
      <ul className="list-disc pl-6 space-y-2 mb-8">
        <li>To run the app: storing your kitchen, lists, and saved recipes.</li>
        <li>To generate recipe suggestions tailored to your kitchen and preferences.</li>
        <li>To identify ingredients in kitchen photos you choose to scan.</li>
        <li>To estimate ingredient freshness. These are estimates, not food-safety dates.</li>
      </ul>
      <p className="mb-8">We do not sell your personal information.</p>

      <h2 className="text-xl font-semibold mb-3">Service providers</h2>
      <p className="mb-3">We rely on a small number of providers to operate Grovr:</p>
      <ul className="list-disc pl-6 space-y-2 mb-8">
        <li>
          <strong>Clerk</strong> for account sign-in and authentication.
        </li>
        <li>
          <strong>OpenAI</strong> to generate recipe suggestions and to identify ingredients in
          kitchen photos you scan. Your kitchen items, preferences, and recipe feedback are sent to
          OpenAI when recipes are generated, and a kitchen photo is sent when you scan one. Messages
          you send in the recipe chat and in Cook mode are sent to OpenAI to answer them, and are
          screened by OpenAI&apos;s safety checks. Names of items you add to your kitchen or
          shopping list are sent to confirm they&apos;re food. Your email address is not. OpenAI handles this data under its API data policies, which do not
          use it to train their models but may keep it for a limited time to monitor for abuse.
        </li>
        <li>
          <strong>Neon</strong> to store app data in a database.
        </li>
        <li>
          <strong>Vercel</strong> to host our servers.
        </li>
      </ul>

      <h2 className="text-xl font-semibold mb-3">Deleting your data</h2>
      <p className="mb-8">
        You can delete your account at any time from the Profile tab in the app (Delete account).
        This permanently deletes your account and all associated data, including your kitchen,
        lists, saved recipes, preferences, and feedback.
      </p>

      <h2 className="text-xl font-semibold mb-3">Children</h2>
      <p className="mb-8">Grovr is not directed to children under 13.</p>

      <h2 className="text-xl font-semibold mb-3">Changes</h2>
      <p className="mb-8">
        If we change this policy, we&apos;ll update the effective date above.
      </p>

      <h2 className="text-xl font-semibold mb-3">Contact</h2>
      <p>
        Questions? Email{" "}
        <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>
        .
      </p>
    </main>
  );
}
