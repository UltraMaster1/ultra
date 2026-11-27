import { describe, expect, it } from "vitest";
import { AppSpec, findPlaceholders } from "@/lib/spec/schema";
import { SAMPLE_DRAFT_SPEC, SAMPLE_SPEC } from "@/lib/spec/sample";

const clone = <T,>(v: T): T => structuredClone(v);

describe("App Spec schema", () => {
  it("accepts both samples", () => {
    expect(AppSpec.safeParse(SAMPLE_SPEC).success).toBe(true);
    expect(AppSpec.safeParse(SAMPLE_DRAFT_SPEC).success).toBe(true);
  });

  it("rejects unknown keys anywhere (no smuggled HTML, CSS or scripts)", () => {
    const a = clone(SAMPLE_SPEC) as unknown as Record<string, unknown>;
    a.customCss = "body{}";
    expect(AppSpec.safeParse(a).success).toBe(false);
    const b = clone(SAMPLE_SPEC);
    (b.sections[0] as unknown as Record<string, unknown>).html = "<script>alert(1)</script>";
    expect(AppSpec.safeParse(b).success).toBe(false);
  });

  it("has no section type for testimonials, reviews, logos or stats", () => {
    for (const type of ["testimonials", "reviews", "logos", "stats"]) {
      const s = clone(SAMPLE_SPEC);
      (s.sections as unknown[]).push({ type, items: [] });
      expect(AppSpec.safeParse(s).success, type).toBe(false);
    }
  });

  it("bounds strings and lists", () => {
    const s = clone(SAMPLE_SPEC);
    s.brand.name = "x".repeat(61);
    expect(AppSpec.safeParse(s).success).toBe(false);
    const t = clone(SAMPLE_SPEC);
    t.sections = Array.from({ length: 9 }, () => ({ type: "pricing" as const, title: "P" }));
    expect(AppSpec.safeParse(t).success).toBe(false);
  });

  it("only allows 6-digit hex accents (no CSS injection through colours)", () => {
    for (const accent of ["red", "#fff", "#12345g", "#123456;background:url(x)", "var(--x)"]) {
      const s = clone(SAMPLE_SPEC);
      s.brand.palette.accent = accent;
      expect(AppSpec.safeParse(s).success, accent).toBe(false);
    }
  });

  it("checks cross-references: content plans must exist, ids unique, one hero", () => {
    const a = clone(SAMPLE_SPEC);
    a.content[0]!.requiredPlanIds = ["ghost"];
    expect(AppSpec.safeParse(a).success).toBe(false);
    const b = clone(SAMPLE_SPEC);
    b.plans.push(clone(b.plans[0]!));
    expect(AppSpec.safeParse(b).success).toBe(false);
    const c = clone(SAMPLE_SPEC);
    c.sections.push(clone(c.sections[0]!));
    expect(AppSpec.safeParse(c).success).toBe(false);
  });

  it("video content needs a well-formed video id, and only video content has one", () => {
    const s = clone(SAMPLE_SPEC);
    s.content.push({ id: "v", title: "V", kind: "video", requiredPlanIds: [] });
    expect(AppSpec.safeParse(s).success).toBe(false);
    s.content[s.content.length - 1]!.video = { provider: "youtube", id: "abc\"><script" };
    expect(AppSpec.safeParse(s).success).toBe(false);
    s.content[s.content.length - 1]!.video = { provider: "youtube", id: "dQw4w9WgXcQ" };
    expect(AppSpec.safeParse(s).success).toBe(true);
  });

  it("prices are integer cents in range, or a placeholder", () => {
    for (const amountCents of [99, 10.5, 10_000_001, -1]) {
      const s = clone(SAMPLE_SPEC);
      s.plans[0]!.price = { amountCents };
      expect(AppSpec.safeParse(s).success, String(amountCents)).toBe(false);
    }
  });

  it("finds every placeholder the founder still has to fill", () => {
    expect(findPlaceholders(SAMPLE_SPEC)).toEqual([]);
    expect(findPlaceholders(SAMPLE_DRAFT_SPEC).map((p) => p.path.join("."))).toEqual(["sections.0.subhead", "plans.1.price"]);
  });

  it("requires exactly one hero, first", () => {
    const noHero = clone(SAMPLE_SPEC);
    noHero.sections = noHero.sections.filter((x) => x.type !== "hero");
    expect(AppSpec.safeParse(noHero).success).toBe(false);
    const late = clone(SAMPLE_SPEC);
    late.sections.push(late.sections.shift()!);
    expect(AppSpec.safeParse(late).success).toBe(false);
  });

  it("allows at most one pricing section", () => {
    const two = clone(SAMPLE_SPEC);
    const pricing = two.sections.find((x) => x.type === "pricing")!;
    two.sections.push(structuredClone(pricing));
    expect(AppSpec.safeParse(two).success).toBe(false);
  });
});
