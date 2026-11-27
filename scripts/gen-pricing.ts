// Generates docs/PRICING.md from src/config/plans.ts — the file the marketing-site team reads.
// `--check` fails if the committed doc is out of date.
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PLANS } from "../src/config/plans";
import { formatUsd } from "../src/lib/money";

const out = resolve(import.meta.dirname, "../docs/PRICING.md");

export function render(): string {
  const rows = PLANS.map((p) =>
    [
      p.recommended ? `${p.name} (recommended)` : p.name,
      formatUsd(p.monthlyCents),
      formatUsd(p.yearlyCents),
      p.maxApps === null ? "Unlimited" : String(p.maxApps),
      p.aiCreditsPerMonth.toLocaleString("en-US"),
      `${p.platformFeeBps / 100}%`,
      p.customDomain ? "Yes" : "No",
    ].join(" | "),
  );
  return `# Ultra pricing

Generated from \`src/config/plans.ts\` by \`scripts/gen-pricing.ts\`. Do not edit by hand; never retype these numbers elsewhere.

| Plan | Monthly | Yearly | Apps | AI edits / month | Platform fee on sales | Custom domain |
| --- | --- | --- | --- | --- | --- | --- |
${rows.map((r) => `| ${r} |`).join("\n")}

Stripe's card processing fee is separate and paid by the founder's own Stripe account (direct charges). Prices are in US dollars.
`;
}

const doc = render();
if (process.argv.includes("--check")) {
  if (readFileSync(out, "utf8") !== doc) {
    console.error("docs/PRICING.md is out of date. Run: npm run gen");
    process.exit(1);
  }
} else {
  writeFileSync(out, doc);
}
