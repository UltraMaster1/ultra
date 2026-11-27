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
