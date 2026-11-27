import { describe, expect, it } from "vitest";
import { routeFor } from "@/lib/sites/host";

const r = (host: string, path = "/") => routeFor(host, path, "ultraapps.com");

describe("host routing", () => {
  it("serves the product on the root domain and bare localhost", () => {
    expect(r("getultra.com")).toEqual({ kind: "product" });
    expect(r("localhost:3000")).toEqual({ kind: "product" });
    expect(r("ultraapps.com")).toEqual({ kind: "product" });
  });

  it("routes app subdomains, with ports and case ignored", () => {
    expect(r("Yoga.UltraApps.com:443", "/members")).toEqual({ kind: "app", slug: "yoga", path: "/members" });
    expect(r("demo.localhost:3000", "/")).toEqual({ kind: "app", slug: "demo", path: "/" });
  });

  it("routes the preview host by its first path segment", () => {
    expect(r("preview.ultraapps.com", "/yoga/members/welcome")).toEqual({ kind: "preview", slug: "yoga", path: "/members/welcome" });
    expect(r("preview.ultraapps.com", "/yoga")).toEqual({ kind: "preview", slug: "yoga", path: "/" });
  });

  it("refuses reserved, malformed and nested hosts", () => {
    for (const host of ["admin.ultraapps.com", "www.ultraapps.com", "getultra.ultraapps.com", "a.b.ultraapps.com", "-x.ultraapps.com"]) {
      expect(r(host), host).toEqual({ kind: "not-found" });
    }
    expect(r("preview.ultraapps.com", "/")).toEqual({ kind: "not-found" });
    expect(r("preview.ultraapps.com", "/../etc")).toEqual({ kind: "not-found" });
  });

  it("does not treat look-alike domains as the apps domain", () => {
    expect(r("yoga.ultraapps.com.evil.com")).toEqual({ kind: "product" });
    expect(r("yoga.notultraapps.com")).toEqual({ kind: "product" });
  });
});

import { pathExists } from "@/lib/sites/registry";
import { SAMPLE_SPEC } from "@/lib/spec/sample";

describe("paths inside an app", () => {
  it("knows which pages exist", () => {
    for (const p of ["/", "/members", "/members/welcome", "/join/monthly", "/members/"]) expect(pathExists(SAMPLE_SPEC, p), p).toBe(true);
    for (const p of ["/nope", "/members/nope", "/join/nope", "/join", "/members/welcome/extra", "/sites/demo"]) expect(pathExists(SAMPLE_SPEC, p), p).toBe(false);
  });
});
