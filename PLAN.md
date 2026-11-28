# Ultra — PLAN.md (M0)

Status: **M0 approved. M1 complete and live on Supabase (2026-11-27); awaiting approval to start M2.**
Source brief: `docs/MASTER_PROMPT.md`. Last updated: 2026-11-27.

---

## 1. What we're building

Ultra turns a chat description of a business into a live, secure, paid membership app. The AI never writes app code: it writes a validated **App Spec** (JSON), and one hardened template renders it. Founders get paid through Stripe Connect; Ultra earns a platform fee on every sale plus subscription plans. North star: minutes from first message to a completed checkout on a live app (target under 15).

---

## 2. Architecture

```
  getultra.com  (ROOT_DOMAIN)                    <slug>.ultraapps.com  (APPS_DOMAIN, on Public Suffix List)
  ├─ /            product marketing               ├─ generated app: landing, pricing, sign-in,
  ├─ /pricing     from plans.ts                   │  member area, account
  ├─ /legal/*     trust pages                     └─ custom domains (M7) → same renderer
  │               (agency: ultrasoftware.dev, separate repo)
  ├─ /app/*       builder + dashboard (auth)       preview.ultraapps.<tld>  sandboxed, cookieless
  └─ /admin       owner only (allowlist + MFA)     iframe used by the builder for live preview
                     │
   One Next.js 16 app on Vercel Pro; proxy.ts routes by host. /_sites/* returns 404 on ROOT_DOMAIN.
   Services: Anthropic (Sonnet/Haiku) · Supabase (Postgres+RLS, Auth, Storage) · Stripe (Connect + Billing)
             Resend (all auth + lifecycle email) · PostHog · Sentry
```

### 2.1 Key decisions

| # | Decision | Why |
|---|---|---|
| D1 | One Next.js codebase, host-based routing. | One deploy, one design system, lowest cost. |
| D2 | AI outputs App Spec JSON only (Zod `.strict()`); template renders it. | Reliability and security through constraint. |
| D3 | Spec versions are immutable rows; `apps.published_version_id` points at live. | Undo, preview-vs-live, audit trail. |
| D4 | Single Supabase project; tenant key column is `workspace_id` (the brief's `tenant_id`, renamed; logged in DECISIONS.md). RLS on every table. Exempt from tenant key, service-role only: `stripe_events`, `anon_drafts`, `rate_limits`. | Brief mandate, cheap scale. |
| D5 | Founders and members share `auth.users`; roles live in our tables only. | One auth system. |
| D6 | **Generated apps on a separate registrable domain** `APPS_DOMAIN`, submitted to the Public Suffix List. Host-only cookies. Builder preview renders in a sandboxed, cookieless iframe on `preview.APPS_DOMAIN`. Slug blocklist includes brand-confusables (`ultra`, `login`, `signin`, `account`, `secure`, `verify`, `support`, …). | Generated apps can never read builder cookies or phish as Ultra on Ultra's own domain. |
| D7 | **Founders' sales use Stripe Connect Express with *direct charges*** on the founder's connected account plus `application_fee_amount` / `application_fee_percent`. The founder is merchant of record, Stripe's processing fees are paid by the connected account, and Ultra's fee is pure margin. **Founder approval needed (Q3).** | Fixes a critical finding: with destination charges Ultra pays Stripe's ~2.9% + 30¢, so at a 1–2% platform fee every sale loses money. |
| D8 | Webhooks: **`/api/stripe/connect-webhook`** receives all connected-account events (`checkout.session.completed`, `invoice.*`, `customer.subscription.*`, `charge.refunded`, `charge.dispute.*`, `account.updated`, `account.application.deauthorized`, `payout.failed`). **`/api/stripe/billing-webhook`** receives Ultra's own plan events. Separate secrets. Every event: verify signature → upsert `stripe_events` → process → set `processed_at`; skip only if `processed_at` is set. Handlers **re-fetch the object from Stripe** rather than trusting event payloads or order. | Correct routing for direct charges; ordering-safe idempotency. |
| D9 | Money is integer minor units (`bigint`) plus currency. **v1: USD only, US connected accounts only.** | No float money; avoids cross-border `on_behalf_of` limits. |
| D10 | One typed config `src/config/plans.ts` drives the pricing page, limit checks, Stripe product sync and generated `docs/PRICING.md`. The plan of record is `subscriptions.plan_id` (no duplicate on `workspaces`). | One source of truth for both teams. |
| D11 | Streaming: the spec is generated section by section, each validated on arrival and rendered into the preview. Edits **regenerate whole sections** (not JSON patches) through the same validators. | Robust, one code path. |
| D12 | **Fees follow the founder's current Ultra plan.** One-time charges set `application_fee_amount` at creation. Subscriptions set `application_fee_percent`; when the founder's plan changes, a job updates `application_fee_percent` on all their active member subscriptions. `payments.fee_minor` is recorded from Stripe's actual application fee object, never computed by us. | Fixes the "renewals keep the old fee forever" finding. |
| D13 | **Refunds and disputes:** refunds are issued on the connected account with `refund_application_fee` per the Terms (default: Ultra refunds its fee on full refunds). `charge.refunded` revokes access. `charge.dispute.created` suspends that member's access and flags the app in admin. The Terms state that founders bear chargebacks; Ultra remains liable for Express negative balances, so Stripe Radar is on by default and repeated disputes auto-flag the app. An e2e test covers each case. | Fixes the missing refund and dispute flows. |
| D14 | `/admin` requires an env allowlist of user IDs, Supabase MFA, and writes an `audit_log` row per action. | Least privilege. |
| D15 | **All auth email goes through a Supabase Send Email Hook to Resend**, branded per app. Redirect allowlist `https://*.APPS_DOMAIN/**` and `https://ROOT_DOMAIN/**`. Custom domains (M7) authenticate via `{slug}.APPS_DOMAIN` and hand off. | Supabase's built-in SMTP would block M3–M4. |

---

## 3. Data model

All tables have RLS enabled. **Policies are per command** (`select`, `insert`, `update` and `delete` each defined separately). The default is deny.

| Table | Founder access | Member access | Writes happen via |
|---|---|---|---|
| `workspaces` (id, name, owner_user_id) | SELECT own; UPDATE `name` only | none | founder |
| `workspace_members` (workspace_id, user_id, role) | SELECT own | none | service role on sign-up |
| `apps` (id, workspace_id, slug, status, published_version_id, custom_domain) | SELECT; INSERT draft; UPDATE `name` only | none | `status` and `published_version_id` change **only** through the security-definer `publish()` / `unpublish()` RPCs, which run the security gate; `suspended` is set only by the admin RPC |
| `app_spec_versions` (id, app_id, workspace_id, version, spec, schema_version, created_by) | SELECT, INSERT (validated server-side) | none | **no UPDATE/DELETE** |
| `chat_messages` | SELECT, INSERT | none | founder |
| `stripe_accounts` | SELECT | none | service role (webhooks) |
| `app_plans` (amount_minor, currency, interval, stripe_price_id) | SELECT | SELECT active plans of the app they're viewing (via server) | service role on publish |
| `app_members` (status = raw Stripe status, cancel_at_period_end, current_period_end) | SELECT | SELECT own row | service role (webhooks + checkout-success upsert) |
| `payments` (amount_minor, fee_minor from Stripe, currency, status) | SELECT | none | service role |
| `subscriptions` (Ultra's billing of founders) | SELECT | none | service role |
| `ai_usage`, `credit_grants` | SELECT | none | service role |
| `security_checks`, `moderation_flags`, `audit_log` | SELECT | none | service role |
| `referrals` (referrer_workspace_id, referred_workspace_id, status, reward) | SELECT own | none | service role |
| `gated_content` (app_id, workspace_id, content_id, body, storage_path) | SELECT, INSERT, UPDATE | SELECT only when an `app_members` row grants access (policy joins on member status) | founder |
| `stripe_events`, `anon_drafts`, `rate_limits` | none | none | service role only |

M1 tests: for every table and every command, tenant A cannot touch tenant B; a founder cannot perform any write marked service-role; a member of app A cannot read app B; a non-member cannot read `gated_content`.

### 3.1 Checkout and access gating rules

- Checkout sessions are created **server-side only**, for a signed-in member, using a price that is verified to belong to that app's `app_plans`. `client_reference_id` = the member's `app_members.id`.
- The success URL retrieves the session from Stripe server-side and runs the **same idempotent upsert** as the webhook, so access is instant even if the webhook is late.
- Access is granted for Stripe statuses `active`, `trialing` and `past_due` (Stripe retries during dunning), and until `current_period_end` when `cancel_at_period_end` is true. It is denied for `unpaid`, `canceled` and `incomplete_expired`, and on refund or dispute.
- If the founder's `charges_enabled` becomes false, new checkouts are disabled with a clear message, existing members keep access, and the founder sees an alert.

---

## 4. App Spec schema (v1, Zod sketch)

```ts
Placeholder = { placeholder: true, hint: string }            // must be replaced before publish
Price      = { amountCents: int(100..10_000_000) } | Placeholder   // stored as amount_minor bigint
AppSpec = {
  schemaVersion: 1,
  brand: { name, tagline, tone: enum, palette: { accent: Hex (AA-derived), mode: 'light'|'dark'|'auto' }, typePairing: enum, imageryStyle: enum },
  sections: Section[] (1..8)   // exactly one hero, first; at most one pricing
  plans: Plan[] (1..4) = { id, name, price: Price, currency: 'usd', interval: enum, features: string[] (≤8) },
  content: GatedRef[] (≤50) = { id, title, summary?, kind: 'post'|'download'|'link'|'video', video?, requiredPlanIds }  // NO bodies in the spec
}
Section = hero | features | pricing | faq | cta | text           // no testimonial or stats types in v1
video   = { provider: 'youtube'|'vimeo', id: /^[A-Za-z0-9_-]{6,20}$/ } // embed built from an id, never a URL
```

- Gated bodies live in `gated_content` (RLS) and files in **private Storage behind short-lived signed URLs**. Gated routes are dynamic, `no-store`, and never cached in shared caches.
- **The publish gate walks the spec tree** for any remaining `Placeholder` values, and runs a **claim detector** over all copy for numbers and social-proof claims ("10,000 members", "#1", "rated", "trusted by"). Findings block publish until the founder confirms or edits them.
- Imagery in v1: flat, palette-derived shapes and type-led layouts (no gradients, no stock photos, no AI images of people). Founder uploads come in M5.75.

---

## 5. Routes

| Route | Who | What |
|---|---|---|
| `/`, `/pricing`, `/legal/*`, `/changelog` | public | Product marketing (agency site is ultrasoftware.dev) |
| `/start` | anonymous | Describe your business → anonymous draft |
| `/app`, `/app/[appId]/build`, `/app/[appId]/publish`, `/app/settings/billing` | founder | Builder, publish, dashboard, our billing |
| `/admin` | owner (D14) | Admin panel |
| `/api/ai/*` | founder / anonymous draft | Rate limited, capped |
| `/api/stripe/connect-webhook`, `/api/stripe/billing-webhook` | Stripe | See D8 |
| `{slug}.APPS_DOMAIN/*` | public + members | Generated app |

Anonymous drafts: `anon_drafts` table (service-role only), keyed by a signed httpOnly cookie, claimed on sign-up, 7-day expiry.

---

## 6. AI pipeline and abuse limits

1. **Clarify** (Haiku): 3–5 questions max.
2. **Build** (Sonnet, prompt-cached system prompt, schema and examples): section by section, each validated; one retry with the error; then a safe default for that section, and the founder is told.
3. **Edit**: regenerates the affected section(s) with the same validators. Haiku is used for single-section edits; Sonnet when an edit touches several.
4. **Free fixes**: only for edits to a section the AI changed in the last 30 minutes, capped at 20% of the plan's monthly credits; classifier decision logged.
5. **Acceptable-use classifier** at publish.
6. **Rate limiting**: a Postgres token-bucket (`rate_limits` table, atomic function) per user, per IP and per draft, plus a **global daily anonymous AI spend kill switch** (env-configured ceiling).
7. Founder text is data: the template never interprets spec strings as instructions or markup; everything is escaped.

---

## 7. Security gate (blocks publish)

1. The version validates against the current schema.
2. No `Placeholder` values remain, and claim-detector findings are resolved.
3. Stripe `charges_enabled` is true.
4. Every plan has an active Stripe price.
5. **Webhook health:** the Connect webhook endpoint is registered and its last delivery succeeded, checked via the Stripe API.
6. RLS is enabled on every table (catalog check).
7. No secret-shaped strings appear in the spec.
8. The acceptable-use check passes.
9. Template invariant: member routes require auth (covered by e2e tests).

Results are stored in `security_checks`.

**Test purchases** in live mode use a 100%-off, single-use promotion code generated for the founder, so no real money moves.

---

## 8. Alignment with the agency site

Decided 2026-11-27: Ultra (this product) has its own repo, database and deploy at getultra.com. The agency, Ultra Studio, stays at ultrasoftware.dev (UltraMaster1/ultra-build-your-plan, TanStack + Lovable, live database). Sharing one codebase was rejected: it would put founders' payments and a multi-tenant builder on the agency's live database with no test copy. The brand stays one: `design/tokens/brand.json` mirrors the agency's `src/styles.css` (colors, Outfit/Figtree), the logo is shared, and cross-team decisions go in `docs/DECISIONS.md` here and the agency repo's docs.

---

## 9. Risks and monthly burn

| Risk | Mitigation |
|---|---|
| Product and agency drift apart | Shared tokens mirrored from the agency, DECISIONS.md, brand doc |
| Wildcard subdomains need a domain and DNS | Buy ROOT_DOMAIN and APPS_DOMAIN early (Q2); dev uses `*.localhost` |
| Chargebacks and negative balances | D7, D13, Radar, auto-flag |
| AI cost abuse | §6 limits and kill switch |
| Phishing apps on our domain | D6 separate apps domain + PSL, AUP classifier, admin suspend |
| Scope creep | Milestone gates |

| Monthly fixed cost (before revenue) | Cost |
|---|---|
| Vercel Pro (Hobby forbids commercial use) | $20 |
| Supabase Pro | $25 |
| Two domains (amortized) | ~$3 |
| Resend, PostHog, Sentry, status page | $0 (free tiers) |
| Anthropic API | usage-based, capped by §6 |
| **Total fixed** | **~$48/month** |

---

## 10. Milestones (scope assignments from review included)

**Order changed 2026-11-27 (positioning):** prompt-to-app is being commoditised by the model labs, so the AI builder is Ultra's on-ramp, not its moat. The moat is the money layer and the network: payments through Connect, affiliates and discovery. M3 ships at its current scope, then M4 payments, M5 publish and M5.9 growth loops come before any further builder work.

- [x] **M0 Plan** — approved 2026-11-27
- [x] **M1 Foundation** (done 2026-11-27; awaiting founder approval) — repo, strict TS, tokens, shadcn, env validation, schema with per-command RLS + full isolation/forbidden-write tests, rate-limit function, Send Email Hook → Resend, shared alignment files, CI
- [x] **M2 Template** (done 2026-11-27; awaiting founder approval) — renderer for a sample spec, every state designed, signed private previews, edge-case fixtures, Lighthouse 95+
- [ ] **M3 AI builder** — clarify → streamed sectional build → section edits → **click-to-edit text in place** → caps, free-fix rules, kill switch. From the teardown: live preview of the founder's own app within a minute; fixed credit price shown before each edit; failed generations refund automatically; undo and free restore of any version; a stop button that always works
- [ ] **M4 Payments** — Express onboarding (US), direct charges, checkout binding, access gating (§3.1), refunds, disputes, `charges_enabled` loss, gated content with signed URLs, e2e for each. From the teardown: free trials, coupons, annual discounts, failed-payment recovery with a members-in-retry view, two-click cancellation
- [ ] **M5 Publish** — security gate (incl. webhook health and claim detector), APPS_DOMAIN routing, publish/unpublish RPCs, live-mode test purchase via 100%-off code, revenue dashboard. lookupSite must validate the spec and refuse leftover placeholders itself, so the proxy decides every 404 before streaming. Published apps never go dark over credits (credits gate building only); opt-in showcase of live apps
- [ ] **M5.5 Our billing** — plans.ts, Stripe Billing sync, pricing page + fee calculator (states Stripe's processing fee separately), limits, upgrade moments, top-ups, portal, grace period, fee-percent update job (D12)
- [ ] **M5.75 Company essentials** — emails, analytics funnel, admin (D14), AUP classifier, **referral model + badge**, trust pages (Terms incl. chargeback and refund policy), support agent, changelog, founder image uploads
- [ ] **M5.9 Growth loops** — per-app affiliate program on by default (founder sets the share, paid via Connect); Ultra founder-referral rate in plans.ts; opt-in discovery directory ranked only by verified signals (paying members, retention), never ratings or claims
- [ ] **M6 Polish and hardening** — golden-path e2e under 15 minutes, a11y, performance, Sentry, final route-by-route security review, LAUNCH_CHECKLIST.md
- [ ] **M7 Custom domains** (Builder feature; after launch) — Vercel domains API, verification, auth hand-off via APPS_DOMAIN
- [ ] **M8 Template v2** (after launch) — member posts and comments, points, levels, streaks, leaderboard (new section types: still data, not code), gifted memberships

---

## 11. Open questions (blocking)

- ~~Q1 Shared repo~~ Answered: separate repo for the product; agency repo stays separate (§8).
- ~~Q2 Domains~~ Approved: getultra.com (product) and ultraapps.com (generated apps). Founder to register both.
- ~~Q3~~ Approved 2026-11-27. Original question: approve D7 (direct charges; founder is merchant of record and pays Stripe's processing fees; Ultra's fee is pure margin; founders bear chargebacks per the Terms). The alternative (destination charges) loses money on every sale at our fee levels unless we add Stripe's costs on top of our fee. To verify against Stripe's current docs in M4: Express + direct-charge support and the Connect pricing model that fits.
- **Q4 Accounts (approved; founder creating them):** you'll need to create Supabase, Stripe (test mode), Anthropic, Vercel and Resend accounts and add the keys as environment variables before M1 can run its integration tests. Never paste secret keys into chat.
