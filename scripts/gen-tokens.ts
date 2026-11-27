// Generates src/app/tokens.css from design/tokens/brand.json.
// `--check` fails if the committed CSS is out of date (used by `npm run check`).
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

type Tokens = {
  font: Record<string, string>;
  motion: Record<string, string>;
  radius: Record<string, string>;
  color: { light: Record<string, string>; dark: Record<string, string> };
};

const root = resolve(import.meta.dirname, "..");
const tokens = JSON.parse(readFileSync(resolve(root, "design/tokens/brand.json"), "utf8")) as Tokens;
const out = resolve(root, "src/app/tokens.css");

const vars = (prefix: string, map: Record<string, string>) =>
  Object.entries(map).map(([k, v]) => `  --${prefix}${k}: ${v};`).join("\n");

export function render(): string {
  return `/* Generated from design/tokens/brand.json by scripts/gen-tokens.ts. Do not edit by hand. */
:root {
  color-scheme: light;
${vars("", tokens.color.light)}
${vars("brand-font-", tokens.font)}
${vars("motion-", tokens.motion)}
${vars("brand-radius-", tokens.radius)}
}

@media (prefers-color-scheme: dark) {
  :root:not(.light) {
    color-scheme: dark;
${vars("", tokens.color.dark).replace(/^ {2}/gm, "    ")}
  }
}

.dark {
  color-scheme: dark;
${vars("", tokens.color.dark)}
}
`;
}

const css = render();
if (process.argv.includes("--check")) {
  const current = readFileSync(out, "utf8");
  if (current !== css) {
    console.error("src/app/tokens.css is out of date. Run: npm run gen");
    process.exit(1);
  }
} else {
  writeFileSync(out, css);
}
