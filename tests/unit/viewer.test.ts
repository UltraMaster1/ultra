import { describe, expect, it } from "vitest";
import { canOpen, viewerFromPreviewParam } from "@/components/site/viewer";

describe("viewer", () => {
  const plans = ["monthly", "yearly"];
  it("maps preview params, refusing unknown plans", () => {
    expect(viewerFromPreviewParam(undefined, plans)).toEqual({ kind: "visitor" });
    expect(viewerFromPreviewParam("member", plans)).toEqual({ kind: "member", planIds: plans });
    expect(viewerFromPreviewParam("member:monthly", plans)).toEqual({ kind: "member", planIds: ["monthly"] });
    expect(viewerFromPreviewParam("member:ghost", plans)).toEqual({ kind: "visitor" });
    expect(viewerFromPreviewParam("lapsed", plans)).toEqual({ kind: "lapsed" });
  });

  it("matches the database's access rule", () => {
    expect(canOpen({ kind: "visitor" }, [])).toBe(false);
    expect(canOpen({ kind: "lapsed" }, [])).toBe(false);
    expect(canOpen({ kind: "member", planIds: ["monthly"] }, [])).toBe(true);
    expect(canOpen({ kind: "member", planIds: ["monthly"] }, ["yearly"])).toBe(false);
    expect(canOpen({ kind: "member", planIds: ["yearly"] }, ["yearly"])).toBe(true);
  });
});
