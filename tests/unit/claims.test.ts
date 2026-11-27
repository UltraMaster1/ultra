import { describe, expect, it } from "vitest";
import { detectClaims } from "@/lib/spec/claims";
import { SAMPLE_SPEC } from "@/lib/spec/sample";
import type { AppSpec } from "@/lib/spec/schema";

const withHeadline = (headline: string): AppSpec => ({
  ...SAMPLE_SPEC,
  sections: [{ type: "hero", headline, subhead: "x", ctaLabel: "Go" }, ...SAMPLE_SPEC.sections.slice(1)],
});

describe("claim detector", () => {
  it("finds nothing in an honest app", () => {
    expect(detectClaims(SAMPLE_SPEC)).toEqual([]);
  });

  const cases: [string, string][] = [
    ["Loved by 12,000 members", "count"],
    ["Join 500+ studios", "count"],
    ["Rated 4.9/5", "rating"],
    ["4.8 stars on every app store", "rating"],
    ["★★★★★", "rating"],
    ["“Changed my life” — Sarah K.", "testimonial"],
    ["What members say", "testimonial"],
    ["As seen in Forbes", "press"],
    ["Trusted by top coaches", "press"],
    ["The #1 yoga app", "superlative"],
    ["Guaranteed results", "superlative"],
    ["Normally $99, now $9", "price"],
    ["Only $5 a week", "price"],
    ["50% off today", "price"],
  ];
  for (const [text, kind] of cases) {
    it(`flags ${kind}: "${text}"`, () => {
      const claims = detectClaims(withHeadline(text));
      expect(claims.map((c) => c.kind)).toContain(kind);
      expect(claims.find((c) => c.kind === kind)?.path).toBe("sections.0.headline");
    });
  }

  it("checks plan features, FAQ answers and text sections too", () => {
    const spec: AppSpec = {
      ...SAMPLE_SPEC,
      plans: [{ ...SAMPLE_SPEC.plans[0]!, features: ["Trusted by 500+ studios"] }, SAMPLE_SPEC.plans[1]!],
      sections: [...SAMPLE_SPEC.sections, { type: "text", body: "As seen in **Vogue**" }],
    };
    expect(detectClaims(spec).map((c) => c.path).sort()).toEqual(["plans.0.features.0", "sections.5.body"]);
  });

  it("does not flag ordinary words and numbers", () => {
    for (const ok of ["Twenty minutes of yoga", "A new 20-minute session every Monday", "Week 1", "Four-week routine", "100% online classes"]) {
      expect(detectClaims(withHeadline(ok)), ok).toEqual([]);
    }
  });

  it("sees through formatting, links, invisible characters and full-width digits", () => {
    for (const sneaky of ["Join **10,000** members", "[10,000](https://a.com) members", "Only $**9**", "Join 10,000\u200bmembers", "Join １０，０００ members", "Rated *4.9* out of 5"]) {
      expect(detectClaims(withHeadline(sneaky)).length, sneaky).toBeGreaterThan(0);
    }
  });
});
