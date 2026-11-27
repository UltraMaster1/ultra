import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const tokens = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../design/tokens/brand.json"), "utf8")) as {
  color: { light: Record<string, string>; dark: Record<string, string> };
};
// The agency site's stylesheet. Present on machines that also have the agency repo checked out
// (set AGENCY_STYLES to its path); in CI without it, this suite says so and skips.
const agencyCss = process.env.AGENCY_STYLES ?? resolve(import.meta.dirname, "../../../ultra-build-your-plan/src/styles.css");

describe.skipIf(!existsSync(agencyCss))("brand tokens match the agency site", () => {
  const css = existsSync(agencyCss) ? readFileSync(agencyCss, "utf8") : "";
  const block = (selector: RegExp) => css.slice(css.search(selector), css.indexOf("}", css.search(selector)));
  const read = (b: string, name: string) => b.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`))?.[1]?.toLowerCase();

  it("every light colour matches", () => {
    const b = block(/\n {2}--background: #ffffff/);
    for (const [k, v] of Object.entries(tokens.color.light)) expect(read(b, k), k).toBe(v.toLowerCase());
  });

  it("every dark colour matches", () => {
    const b = block(/\n\.dark \{/);
    for (const [k, v] of Object.entries(tokens.color.dark)) expect(read(b, k), k).toBe(v.toLowerCase());
  });
});

describe("standalone logo file", () => {
  it("adapts to dark mode instead of rendering black on black", () => {
    const svg = readFileSync(resolve(import.meta.dirname, "../../design/logo/ultra-mark.svg"), "utf8");
    expect(svg).toContain("prefers-color-scheme:dark");
    expect(svg).not.toContain("currentColor");
  });
});
