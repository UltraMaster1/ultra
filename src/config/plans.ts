// The ONE place Ultra's own plans, limits and platform fees live.
// The pricing page, limit checks, Stripe product sync and docs/PRICING.md all read from here.
// Prices are proposals to test (DECISIONS.md, 2026-11-27).

export type PlanId = "free" | "builder" | "pro";

export type Plan = {
  id: PlanId;
  name: string;
  forWho: string;
  monthlyCents: number; // USD, integer cents
  yearlyCents: number; // USD, integer cents (2 months free)
  maxApps: number | null; // null = unlimited
  aiCreditsPerMonth: number;
  platformFeeBps: number; // basis points of each sale (100 bps = 1%)
  customDomain: boolean;
  recommended: boolean;
  features: readonly string[]; // max 5, shown on the card
};

export const PLANS: readonly Plan[] = [
  {
    id: "free",
    name: "Free",
    forWho: "Try it and make your first sale.",
    monthlyCents: 0,
    yearlyCents: 0,
    maxApps: 1,
    aiCreditsPerMonth: 30,
    platformFeeBps: 500,
    customDomain: false,
    recommended: false,
    features: ["1 app", "30 AI edits a month", "Payments built in", "Security check before publish"],
  },
  {
    id: "builder",
    name: "Builder",
    forWho: "For founders with paying customers.",
    monthlyCents: 2900,
    yearlyCents: 29000,
    maxApps: 3,
    aiCreditsPerMonth: 300,
    platformFeeBps: 200,
    customDomain: true,
    recommended: true,
    features: ["3 apps", "300 AI edits a month", "2% platform fee", "Your own domain", "Remove the Ultra badge"],
  },
  {
    id: "pro",
    name: "Pro",
    forWho: "For businesses that are growing.",
    monthlyCents: 9900,
    yearlyCents: 99000,
    maxApps: null,
    aiCreditsPerMonth: 1500,
    platformFeeBps: 100,
    customDomain: true,
    recommended: false,
    features: ["Unlimited apps", "1,500 AI edits a month", "1% platform fee", "Priority builds", "Everything in Builder"],
  },
] as const;

export const CURRENCY = "usd" as const;

export function planById(id: PlanId): Plan {
  const plan = PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Unknown plan: ${id}`);
  return plan;
}
