import type { AppSpec } from "@/lib/spec/schema";

// A fictional business used to build and test the template. It contains no reviews, statistics,
// member counts or customer names: those are exactly what Ultra never invents.

export const SAMPLE_SPEC: AppSpec = {
  schemaVersion: 1,
  brand: {
    name: "Morning Movement",
    tagline: "Short yoga sessions for busy mornings.",
    tone: "calm",
    palette: { accent: "#2f7d6d", mode: "light" },
    typePairing: "modern",
    imageryStyle: "abstract",
  },
  sections: [
    {
      type: "hero",
      headline: "Twenty minutes of yoga before your day starts.",
      subhead: "New guided sessions every week, a library you can come back to, and plans that fit any schedule.",
      ctaLabel: "See plans",
    },
    {
      type: "features",
      title: "What you get",
      items: [
        { title: "Weekly sessions", body: "A new 20-minute session every Monday, built for beginners and regulars alike." },
        { title: "The full library", body: "Every past session, sorted by focus: mobility, strength or calm." },
        { title: "Printable plans", body: "Four-week routines you can download and stick on the fridge." },
      ],
    },
    { type: "pricing", title: "Choose a plan" },
    {
      type: "faq",
      title: "Questions",
      items: [
        { q: "Do I need experience?", a: "No. Every session starts with the basics and offers easier options." },
        { q: "Can I cancel any time?", a: "Yes. You keep access until the end of the period you paid for." },
      ],
    },
    { type: "cta", headline: "Start tomorrow morning.", ctaLabel: "Join now" },
  ],
  plans: [
    { id: "monthly", name: "Monthly", price: { amountCents: 1200 }, currency: "usd", interval: "month", features: ["All weekly sessions", "Full library"] },
    { id: "yearly", name: "Yearly", price: { amountCents: 9900 }, currency: "usd", interval: "year", features: ["Everything in Monthly", "Printable plans"] },
  ],
  content: [
    { id: "welcome", title: "Start here", summary: "How the sessions work and what you'll need.", kind: "post", requiredPlanIds: [] },
    { id: "mobility-1", title: "Morning mobility, week 1", summary: "A gentle full-body session.", kind: "post", requiredPlanIds: [] },
    { id: "four-week-plan", title: "Four-week routine (PDF)", summary: "Print it and tick off each morning.", kind: "download", requiredPlanIds: ["yearly"] },
  ],
};

/** The same app before the founder has filled everything in: what a fresh AI draft looks like. */
export const SAMPLE_DRAFT_SPEC: AppSpec = {
  ...SAMPLE_SPEC,
  sections: SAMPLE_SPEC.sections.map((s) =>
    s.type === "hero" ? { ...s, subhead: { placeholder: true as const, hint: "Say what members get, in one sentence" } } : s,
  ),
  plans: SAMPLE_SPEC.plans.map((p) => (p.id === "yearly" ? { ...p, price: { placeholder: true as const, hint: "Set your yearly price" } } : p)),
};

export const SAMPLE_GATED_BODIES: Record<string, Record<string, string>> = { demo: {
  welcome:
    "Welcome in. Each session is about **twenty minutes** and needs only a mat.\n\nHow to get the most from it:\n\n- Pick a regular time\n- Start with mobility\n- Skip anything that hurts",
  "mobility-1": "Begin seated. Roll the shoulders back five times, then *slowly* forward.\n\nMove through each pose at your own pace.",
  "four-week-plan": "Download the routine and print it on one page.",
} };
