# Ultra

Describe your business. Get an app that's already taking payments.

Ultra turns a chat description into a live, secure, paid membership app. The product runs at getultra.com; generated apps run on `{slug}.ultraapps.com`. The agency, Ultra Studio, is a separate site (ultrasoftware.dev).

## Start here
- `CLAUDE.md`: the rules every change follows.
- `PLAN.md`: architecture, data model, milestones.
- `docs/DECISIONS.md`: what was decided, when, and why.
- `docs/BRAND.md`, `design/tokens/brand.json`: the brand, shared with the agency.

## Commands
```bash
cp .env.example .env.local   # fill in; never commit
npm install
npm run dev                  # http://localhost:3000
PW_CHANNEL=chrome npm run check   # every gate; needs PostgreSQL 16+ installed locally
```
