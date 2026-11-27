import { describe, expect, it } from "vitest";
import { AppSpec, findPlaceholders } from "@/lib/spec/schema";
import { FIXTURES } from "@/lib/spec/fixtures";
import { detectClaims } from "@/lib/spec/claims";

describe("edge-case fixtures", () => {
  it.each(Object.entries(FIXTURES))("%s is a valid, publishable, claim-free spec", (_, spec) => {
    const r = AppSpec.safeParse(spec);
    expect(r.success, JSON.stringify(r.error?.issues?.slice(0, 3))).toBe(true);
    expect(findPlaceholders(spec)).toEqual([]);
    expect(detectClaims(spec).filter((c) => c.kind !== "price")).toEqual([]);
  });

  it("fx-long really is at the limits", () => {
    const s = FIXTURES["fx-long"]!;
    expect(s.brand.name).toHaveLength(60);
    expect(s.brand.tagline).toHaveLength(120);
    expect(s.plans).toHaveLength(4);
  });
});
