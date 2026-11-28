# Build handoff (read this first in every scheduled session)

Ultra is built milestone by milestone (PLAN.md §10) under the rules in CLAUDE.md. Scheduled
sessions continue the work while the founder is away. This file says exactly where things stand.

## Current milestone: M3 AI builder (approved 2026-11-27)

Done:
- [x] `src/config/ai.ts` models (Sonnet build, Haiku fast), token sizes, anonymous limits
- [x] `src/lib/ai/model.ts` Anthropic adapter (prompt caching) + `complete()`; `fake.ts` deterministic model for ULTRA_TEST_MODE=1
- [x] `src/lib/ai/prompts.ts` build / clarify / edit / repair prompts with the honesty rules
- [x] `src/lib/ai/pipeline.ts` clarify, streamed build (validate each JSON line → one repair → safe defaults), edit as validated ops
- [x] Migration `20261127020000_m3_drafts.sql` (applied live): atomic draft AI-call take/refund, `draft-` slugs reserved
- [x] `src/lib/drafts/store.ts` (Supabase + in-memory test store), `session.ts` (__Host- cookie, hash stored)
- [x] env: ANTHROPIC_API_KEY (optional; AI routes say "paused" without it), ANON_AI_DAILY_TOKEN_CAP, ULTRA_TEST_MODE (refused on deploys)

Done since: registry reads drafts (validated, published-with-placeholders refused); preview framable by the local builder; API routes clarify/build/edit/draft with IP gate, daily kill switch, per-draft calls, refunds; tests/e2e/ai-api.spec.ts.

Next, in order (items 1–3 done):
1. `src/lib/sites/registry.ts`: `lookupSite("draft-<hex>")` reads the draft via `draftStore().byId` (status "draft", so only the signed preview can show it). Validate the spec and refuse placeholders-in-published inside lookupSite (verifier note).
2. Proxy CSP: when `allowLocalhost`, frame-ancestors also allows `http://localhost:*` so the builder can frame the preview in dev/tests.
3. API routes (Node runtime, no-store, JSON errors in plain words):
   - `POST /api/ai/clarify` {idea} → {questions}
   - `POST /api/ai/build` {idea, answers} → NDJSON stream of BuildEvent + final {type:"done"}; saves the spec
   - `POST /api/ai/edit` {instruction} → {ok, reply}; saves on success; refunds the call on failure
   - `GET /api/draft` → {spec, previewUrl (mintPreviewToken(draftSlug(id)), 2h), placeholders, claims}
   - `PUT /api/draft` {spec} → strict AppSpec validation → save (undo and inline edits)
   - Every AI call: zod-validate input (≤ AI.maxPromptChars), per-IP bucket, per-draft `takeCall`, global daily token bucket (ANON_AI_DAILY_TOKEN_CAP ?? AI.anon.dailyTokenCap); model = fakeModel() in test mode, anthropicModel(key) otherwise, 503 "The builder is paused" if neither; refund the call on model failure.
4. Builder UI in `src/app/(product)/`: the cleanest possible. Apple restraint, one primary action per screen, Outfit/Figtree, tokens from globals.css, 375 px first, full dark mode, motion 120/220/420 ms, reduced motion.
   - `/start`: one large field "What membership will you run?", 3 example chips, "Build my app" (⌘/Ctrl+Enter). Then up to 3 clarifying questions as tappable pills with "Skip".
   - `/build`: desktop = chat panel (380 px) + preview iframe in a device frame (phone/desktop toggle); phone = segmented Preview / Edit. Build progress as a calm checklist. Edit box at the bottom, Undo (client keeps the last 20 specs, PUT to restore), "Before you publish" list (placeholders + claims) with Publish disabled and labelled "Publishing opens soon".
   - Every state: empty, loading (skeletons), error (what happened + fix), offline, out of free edits ("Sign up to keep building", sign-up arrives in M4).
5. Tests: unit for routes' limit logic; e2e (ULTRA_TEST_MODE=1 in playwright.config and lighthouse.sh): start → questions → build → preview shows the app → edit "make it dark" → undo → limits message; Lighthouse ≥ 95 on /start and /build; fixture audit (no h-scroll, headings, 44 px, contrast) on both.
6. `PW_CHANNEL=chrome npm run check` green → commit → push.
7. Attacker reviews in fresh agents (security red team incl. prompt injection, bug hunter, design critic, perf/a11y) → every finding gets a failing test then a fix → zero open.
8. Update PLAN.md (M3 done), DECISIONS.md, this file (next milestone M4), push, send the founder the M3 report with the checklist.

## Standing rules for scheduled sessions
- Never: switch Stripe to live mode, delete data, edit an applied migration, weaken a test or check, commit secrets, force-push.
- Only push to main when `npm run check` passes; otherwise push to a branch `wip/<date>` and note it here.
- Keep this file current at the end of every session (move items to Done, write the next step).
