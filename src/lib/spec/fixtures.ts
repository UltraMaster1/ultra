import type { AppSpec } from "@/lib/spec/schema";

// Edge-case apps for the browser and Lighthouse gates: every field at its maximum length, the
// smallest valid app, auto and dark modes, grey and harsh accents, four plans, right-to-left text,
// emoji and a video-only library. Served only when ULTRA_FIXTURES=1 (refused in production by
// env.ts). Like the samples, they are fictional and contain no claims.

/** Exactly n characters of ordinary words (no trailing space, which the schema would trim). */
const fill = (n: number) => ("Lorem ipsum dolor sit amet ".repeat(Math.ceil(n / 27)).slice(0, n - 1) + "x").replace(/ x$/, "xx");
const word = (n: number) => "Unbreakable".repeat(Math.ceil(n / 11)).slice(0, n);

const longPlan = (id: string, i: number) => ({
  id,
  name: word(30),
  price: { amountCents: 10_000_000 - i },
  currency: "usd" as const,
  interval: "one_time" as const,
  features: Array.from({ length: 8 }, () => fill(80)),
});

export const FIXTURES: Record<string, AppSpec> = {
  "fx-long": {
    schemaVersion: 1,
    brand: { name: word(60), tagline: fill(120), tone: "bold", palette: { accent: "#ffff00", mode: "light" }, typePairing: "editorial", imageryStyle: "abstract" },
    sections: [
      { type: "hero", headline: word(90), subhead: fill(200), ctaLabel: word(24) },
      { type: "features", title: word(60), items: Array.from({ length: 6 }, () => ({ title: word(48), body: fill(160) })) },
      { type: "pricing", title: fill(60) },
      { type: "faq", title: fill(60), items: Array.from({ length: 8 }, () => ({ q: word(120), a: fill(500) })) },
      { type: "text", title: word(60), body: `${word(400)}\n\n- ${word(200)}\n- [${word(100)}](https://example.com/${word(200)})` },
      { type: "cta", headline: word(90), ctaLabel: word(24) },
    ],
    plans: ["a", "b", "c", "d"].map(longPlan),
    content: Array.from({ length: 12 }, (_, i) => ({ id: `item-${i}`, title: word(80), summary: fill(200), kind: "post" as const, requiredPlanIds: ["a", "b", "c", "d"] })),
  },
  "fx-min": {
    schemaVersion: 1,
    brand: { name: "M", tagline: "", tone: "calm", palette: { accent: "#0a84ff", mode: "light" }, typePairing: "modern", imageryStyle: "none" },
    sections: [{ type: "hero", headline: "Hi", subhead: "One plan.", ctaLabel: "Join" }],
    plans: [{ id: "only", name: "Only", price: { amountCents: 100 }, currency: "usd", interval: "month", features: [] }],
    content: [],
  },
  "fx-auto": {
    schemaVersion: 1,
    brand: { name: "Grey Auto", tagline: "Follows your system setting.", tone: "premium", palette: { accent: "#777777", mode: "auto" }, typePairing: "technical", imageryStyle: "abstract" },
    sections: [
      { type: "hero", headline: "Monochrome, light or dark.", subhead: "A grey accent becomes a deliberate ink look.", ctaLabel: "See plans" },
      { type: "pricing", title: "Four plans" },
      { type: "cta", headline: "Ready?", ctaLabel: "Join" },
    ],
    plans: [
      { id: "p1", name: "One", price: { amountCents: 500 }, currency: "usd", interval: "month", features: ["A"] },
      { id: "p2", name: "Two", price: { amountCents: 1000 }, currency: "usd", interval: "month", features: ["A", "B"] },
      { id: "p3", name: "Three", price: { amountCents: 9000 }, currency: "usd", interval: "year", features: ["A", "B", "C"] },
      { id: "p4", name: "Four", price: { amountCents: 20000 }, currency: "usd", interval: "one_time", features: ["Everything"] },
    ],
    content: [{ id: "intro", title: "Intro", kind: "link", requiredPlanIds: ["p2", "p4"] }],
  },
  "fx-rtl": {
    schemaVersion: 1,
    brand: { name: "نادي الصباح 🌅", tagline: "جلسات قصيرة كل صباح ✨", lang: "ar", tone: "friendly", palette: { accent: "#ff2d55", mode: "dark" }, typePairing: "friendly", imageryStyle: "none" },
    sections: [
      { type: "hero", headline: "ابدأ يومك بهدوء 🧘", subhead: "جلسات جديدة كل أسبوع.", ctaLabel: "الخطط" },
      { type: "features", title: "ماذا تحصل", items: [{ title: "فيديو 🎥", body: "جلسة جديدة كل يوم اثنين." }] },
      { type: "faq", title: "أسئلة", items: [{ q: "هل أحتاج خبرة؟", a: "لا." }] },
      { type: "text", body: "مرحبًا **بك**.\n\n- أولًا\n- ثانيًا" },
    ],
    plans: [{ id: "month", name: "شهري", price: { amountCents: 900 }, currency: "usd", interval: "month", features: ["كل الجلسات"] }],
    content: [{ id: "v1", title: "الجلسة الأولى", kind: "video", video: { provider: "youtube", id: "dQw4w9WgXcQ" }, requiredPlanIds: [] }],
  },
};
