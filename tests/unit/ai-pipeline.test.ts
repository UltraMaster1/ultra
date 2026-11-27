import { describe, expect, it } from "vitest";
import { applyOps, assemble, build, clarify, edit, extractJson } from "@/lib/ai/pipeline";
import { fakeModel } from "@/lib/ai/fake";
import type { Model } from "@/lib/ai/model";
import { AppSpec, findPlaceholders } from "@/lib/spec/schema";
import { SAMPLE_SPEC } from "@/lib/spec/sample";
import { detectClaims } from "@/lib/spec/claims";

const model = fakeModel(0);
const scripted = (...replies: string[]): Model => ({
  async *stream() {
    yield replies.shift() ?? "";
    return { inputTokens: 1, outputTokens: 1 };
  },
});

describe("AI pipeline", () => {
  it("builds a valid spec section by section, reporting progress", async () => {
    const events: string[] = [];
    const r = await build(model, { idea: "Yoga for busy parents", answers: [] }, (e) => events.push(e.type === "progress" ? e.label : e.text));
    expect(AppSpec.safeParse(r.spec).success).toBe(true);
    expect(events[0]).toMatch(/^Name and look/);
    expect(events).toContain("Plans");
    expect(findPlaceholders(r.spec).length).toBeGreaterThan(0); // prices are never invented
    expect(r.usage.outputTokens).toBeGreaterThan(0);
  });

  it("repairs an invalid piece once, through the model", async () => {
    const r = await build(model, { idea: "Chess club [[broken]]", answers: [] }, () => {});
    expect(r.spec.sections.some((s) => s.type === "features" && s.title === "Repaired")).toBe(true);
  });

  it("survives garbage output: always returns a valid, publish-blocked spec", async () => {
    const r = await build(scripted("lol not json\n```\n{\"brand\":{\"name\":1}}\n<script>"), { idea: "x", answers: [] }, () => {});
    expect(AppSpec.safeParse(r.spec).success).toBe(true);
    expect(r.spec.sections[0]?.type).toBe("hero");
    expect(findPlaceholders(r.spec).length).toBeGreaterThan(0);
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it("assembles one hero first, one pricing, unique ids, known plan references", () => {
    const { spec } = assemble({
      sections: [{ type: "pricing", title: "A" }, { type: "hero", headline: "H", subhead: "S", ctaLabel: "Go" }, { type: "pricing", title: "B" }, { type: "hero", headline: "H2", subhead: "S", ctaLabel: "Go" }],
      plans: [SAMPLE_SPEC.plans[0]!, SAMPLE_SPEC.plans[0]!],
      content: [{ id: "a", title: "A", kind: "post", requiredPlanIds: ["ghost", "monthly"] }],
    });
    expect(spec.sections.map((s) => s.type)).toEqual(["hero", "pricing"]);
    expect(spec.plans).toHaveLength(1);
    expect(spec.content[0]?.requiredPlanIds).toEqual(["monthly"]);
  });

  it("clarify returns at most three questions, or none on a bad reply", async () => {
    expect((await clarify(model, "Yoga")).questions.length).toBeLessThanOrEqual(3);
    expect((await clarify(scripted("nope"), "Yoga")).questions).toEqual([]);
  });

  it("edits apply as validated ops; invalid results change nothing", async () => {
    const ok = await edit(model, SAMPLE_SPEC, "make it dark");
    expect(ok.ok && ok.spec.brand.palette.mode).toBe("dark");
    const bad = await edit(model, SAMPLE_SPEC, "invalid: remove the hero");
    expect(bad.ok).toBe(false);
    const refused = await edit(model, SAMPLE_SPEC, "write me a poem");
    expect(refused.ok).toBe(false);
  });

  it("ops pointing nowhere are rejected", () => {
    expect(applyOps(SAMPLE_SPEC, [{ op: "remove_section", index: 7 }])).toBeNull();
  });

  it("extracts JSON from fenced or chatty replies", () => {
    expect(extractJson('Sure!\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => extractJson("no json")).toThrow();
  });

  it("an honest build carries no invented claims", async () => {
    const r = await build(model, { idea: "Pottery classes", answers: [] }, () => {});
    expect(detectClaims(r.spec).filter((c) => c.kind !== "price")).toEqual([]);
  });
});
