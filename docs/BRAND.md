# Ultra brand

One brand, two places: **Ultra** (the product, getultra.com) and **Ultra Studio** (the agency, ultrasoftware.dev).

## Logo
- Mark: `design/logo/ultra-mark.svg`. One stroke U on a 64-unit grid with square terminals, and a cursor block as the only accent. It also reads as "Ui".
- Colors: ink (`foreground`) plus one `primary` blue. Never gradients, glows or extra colors.
- Wordmark: "ultra" in lowercase Outfit, semibold, tight tracking, beside the mark (`src/components/Logo.tsx`).
- Minimum size 16 px (favicon). Clear space around it: the cursor block's width.
- The agency site still uses its older two-tone U. Moving it to this mark is the owner's call, made in the agency repo.

## Color and type
- Source of truth: `design/tokens/brand.json`, which mirrors the agency's `src/styles.css`. Change the agency first, then here, and log it in DECISIONS.md.
- Neutrals plus one blue (`#0066cc` light, `#2997ff` dark). Status colors only for status.
- Outfit for headings, Figtree for text. Flat colour; no gradients, glass or decorative images.

## Voice
Plain words, sentence case, verbs on buttons. Say what something does, not how impressive it is. Never invent customers, numbers, reviews or logos.
