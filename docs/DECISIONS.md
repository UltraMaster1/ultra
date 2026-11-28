# DECISIONS.md — cross-team decision log

Newest first. Both the product session and the marketing-site session read this before work and append here when a decision affects the other.

| Date | Decision | Affects | Status |
|---|---|---|---|
| 2026-11-27 | One master brand "Ultra" with the agency at `/studio` on the same site. Superseded the same day by the separate-repo decision (product at getultra.com, agency at ultrasoftware.dev). | Both | Superseded |
| 2026-11-27 | Plans: Free $0 (5% fee), Builder $29/mo or $290/yr (2%), Pro $99/mo or $990/yr (1%). Source of truth will be `src/config/plans.ts` → generated `docs/PRICING.md`. Marketing site must not retype prices. | Both | Agreed (founder); prices are proposals to test |
| 2026-11-27 | Pricing card label "Recommended" on Builder until real data supports "Most popular". No testimonials, logos or stats until real and permitted. | Both | Agreed |
| 2026-11-27 | Founders' customers pay via Stripe Connect Express **direct charges**: the founder is merchant of record and pays Stripe's processing fees; Ultra takes an application fee. Pricing page must state Stripe's processing fee separately from Ultra's platform fee. | Product, pricing page, legal pages | Approved (see above) |
| 2026-11-27 | Generated apps live on a separate domain (`{slug}.APPS_DOMAIN`), not on the marketing domain. | Both | Approved: ultraapps.com |
| 2026-11-27 | Tenant column is named `workspace_id` (the brief's `tenant_id`). Service-role-only tables without it: `stripe_events`, `anon_drafts`, `rate_limits`. | Product | Decided |
| 2026-11-27 | v1 supports USD and US-based founders only. | Both (marketing copy must not promise other countries yet) | Decided |

## 2026-11-27 · M2 template decisions
- **Private previews are signed links**, not a header or cookie: `preview.<apps-domain>/<slug>.<exp>.<hmac>/…`, HMAC-SHA256 with `PREVIEW_SIGNING_SECRET`, at most 2 hours. Rotating the secret revokes every link. Preview responses are noindex and frameable only by getultra.com.
- **Nonce CSP on every response** from proxy.ts (strict-dynamic scripts, no inline script, frames only youtube-nocookie and Vimeo, `frame-ancestors 'none'` outside the preview).
- **Spec shape:** exactly one hero, first (one h1, correct heading order); at most one pricing section; colour mode `light | dark | auto` (auto follows the visitor via `light-dark()`); near-grey accents become a deliberate monochrome look.
- **Claim detector** (`src/lib/spec/claims.ts`) flags counts, ratings, testimonials, press and superlatives in copy. It is enforced at publish in M5.
- **Edge-case fixtures** (`src/lib/spec/fixtures.ts`) are served only with `ULTRA_FIXTURES=1`; env.ts refuses that and `ALLOW_LOCALHOST_APPS` on any Vercel deploy. They feed the e2e audit (layout, headings, ids, 44 px targets, AA contrast) and Lighthouse.

## 2026-11-27 · Competitor teardown → roadmap
- Studied Base44, Lovable, Bolt, Replit, v0, Whop, Skool, Patreon, Kajabi and Gumroad (doc: "Ultra: Competitor Teardown"). The builders win on one-prompt-to-live and self-serve freemium, and lose users on credit-burning bug loops, security holes and apps going dark. The membership platforms win on distribution (affiliates on by default, discovery, paid reach) and engagement (points, levels, chat).
- Adopted into PLAN.md: refund-on-failure, fixed edit prices, undo/restore and a stop button (M3); trials, coupons, dunning and two-click cancel (M4); never-dark published apps and an opt-in showcase (M5); new M5.9 growth loops (per-app affiliates, founder referrals, verified-signal discovery); new M8 engagement sections.
- Pricing unchanged for now: higher plans already buy a lower fee (Skool's model). Revisit with real usage at M5.5.

## 2026-11-27 · M2 verifier findings (all fixed)
- Rich text runs under a per-call work budget and a nesting cap; pathological input renders as plain text (100k-character bodies parse in milliseconds).
- The claim detector reads text as a visitor sees it (no Markdown, no invisible characters, NFKC), so "**10,000** members" is caught.
- Spec gains `brand.lang`; generated apps have their own root layout that sets `<html lang dir>`. Ultra's product moved to the `(product)` route group.
- The bare apps domain serves nothing (D6).

## 2026-11-27 · Positioning: commerce layer first, AI as the on-ramp
- Founder concern: frontier models will absorb "prompt to app". Agreed for the builder; not for holding money, disputes, payouts, affiliates and discovery, which the labs won't run.
- Ultra is pitched as "start selling memberships today, and we bring you customers". The AI builder stays as the fastest way in and improves for free as models improve.
- Build order: finish M3 at current scope → M4 payments → M5 publish → M5.9 growth loops; further builder features wait.
