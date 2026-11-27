# CLAUDE.md — Ultra project rules

Read this, `PLAN.md`, and `docs/DECISIONS.md` before any work. Full brief: `docs/MASTER_PROMPT.md`.

## Product in one line
Chat → validated App Spec (JSON) → one hardened template → live paid membership app. The AI never writes app code in v1.

## Hard rules (never break)
1. **Secrets server-only.** Never import the service-role key, Stripe secret or Anthropic key into client code. Env vars validated with Zod at boot (`src/env.ts`).
2. **RLS on every table**, every row carries `workspace_id`. New table = RLS policy + tenant-isolation test in the same commit.
3. **Webhooks:** verify signature → insert event ID into `stripe_events` (unique) → process idempotently. Never trust client-reported payment status. Connect and Billing use separate endpoints and secrets.
4. **Money:** integer minor units (`bigint`) + currency on every amount. No floats. Fee rate snapshotted per charge.
5. **AI output is data, never code or instructions.** Spec is Zod-validated (`.strict()`), all strings escaped at render, no `dangerouslySetInnerHTML` with untrusted content, https-only URLs.
6. **Honesty:** never invent testimonials, stats, reviews, prices, logos or "trusted by" claims — in Ultra or in generated apps. Use marked placeholders the founder must replace; publish is blocked while placeholders remain.
7. **Publish gate:** no publish unless the security check passes (see PLAN.md §7).
8. **One config for pricing:** `src/config/plans.ts`. Never hard-code a price, limit or fee anywhere else. `docs/PRICING.md` is generated.
9. **Never weaken a test, lint rule or check to make it pass.** Fix the cause.
10. **Ask first** before: adding a dependency not in the stack, schema changes after M1, deleting data, switching Stripe to live mode, changing a shared route.
11. **Migrations are append-only:** once a migration is applied to the live project, never edit it; add a new file.

## Stack (fixed)
Next.js 16 App Router (routing file is `proxy.ts`, not `middleware.ts`) + TypeScript strict (no `any`, `noUncheckedIndexedAccess`) · Tailwind + shadcn/ui with tokens from `design/tokens` · Supabase (Postgres, Auth, Storage) · Stripe Connect Express + Stripe Billing · Anthropic SDK (Sonnet build, Haiku edits/classify, prompt caching) · Zod · Vercel · Vitest · Playwright · Sentry · Resend · PostHog.

## Design bar
Apple restraint, Stripe clarity. One primary action per screen. Outfit for headings and Figtree for text (same as ultrasoftware.dev), scale 12/14/16/20/24/32/48, 8-pt grid, neutrals + one accent, full dark mode, motion from the shared tokens: 120 ms for a press, 220 ms for a change, 420 ms only for a large settle, ease-out, and nothing under reduced motion. Every state designed: empty, loading (skeletons), error (what happened + the fix), success, offline. Plain copy, verb buttons, no jargon. WCAG 2.2 AA, 44 px targets, 375 px first. Budgets: LCP < 2.5 s, CLS < 0.1, INP < 200 ms, Lighthouse 95+.

## Alignment with the marketing-site session
Shared truth: `docs/BRAND.md`, `design/tokens/`, `docs/PRICING.md` (generated), `docs/DECISIONS.md`. This product lives at getultra.com (its own repo, database and deploy). The agency, Ultra Studio, stays at ultrasoftware.dev in UltraMaster1/ultra-build-your-plan. Routes here: `/` product marketing, `/app` builder, `/legal/*`; generated apps on `{slug}.ultraapps.com`. Colors and fonts come from `design/tokens/brand.json`, which mirrors the agency site's `src/styles.css`. Conflict with these files → stop and ask the founder. Log every cross-team decision in DECISIONS.md with a date.

## Commands
`npm run check` runs every gate: generated files fresh, typecheck, lint, unit tests, database tests (throwaway local Postgres), secret scan, production build, Playwright e2e at 375 px and 1440 px, and Lighthouse (every template page ≥ 95 in all four categories, phone and desktop). Locally set `PW_CHANNEL=chrome` to use the installed Chrome. CI: `.github/workflows/check.yml`. `npm run gen` regenerates tokens.css and docs/PRICING.md. The brand-sync test compares tokens with the agency repo's `src/styles.css` when it is checked out beside this repo (or `AGENCY_STYLES` points at it); CI cannot see that private repo, so run `npm run check` locally after any brand change.

## Process
- Milestones in order (M0 → M6). End of each: generated files, typecheck, lint, unit, database, secret scan, production build and e2e all green (`npm run check`) → attacker agents (security red team, bug hunter, money auditor, design critic, perf/a11y auditor, integration checker) each in fresh context → every finding gets a failing test, then a fix → zero open findings → report → **stop for approval**.
- Builders never review their own work.
- Small commits, clear messages. Tests written with the feature, never later.
- Every report ends with the milestone checklist (done / in progress / next).
