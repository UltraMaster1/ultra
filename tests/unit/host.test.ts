import { describe, expect, it } from "vitest";
import { routeFor } from "@/lib/sites/host";

const r = (host: string, path = "/", allowLocalhost = true) => routeFor(host, path, "ultraapps.com", allowLocalhost);
const TOKEN = `yoga.1900000000.${"a".repeat(43)}`;

describe("host routing", () => {
  it("serves the product on the root domain and bare localhost", () => {
    expect(r("getultra.com")).toEqual({ kind: "product" });
    expect(r("localhost:3000")).toEqual({ kind: "product" });
  });

  it("serves nothing on the bare apps domain, which every tenant shares", () => {
    expect(r("ultraapps.com")).toEqual({ kind: "not-found" });
    expect(r("UltraApps.com:443")).toEqual({ kind: "not-found" });
    expect(r("ultraapps.com.")).toEqual({ kind: "not-found" });
  });

  it("routes app subdomains, with ports and case ignored", () => {
    expect(r("Yoga.UltraApps.com:443", "/members")).toEqual({ kind: "app", slug: "yoga", path: "/members" });
    expect(r("demo.localhost:3000", "/")).toEqual({ kind: "app", slug: "demo", path: "/" });
  });

  it("routes the preview host only through a token-shaped first segment", () => {
    expect(r("preview.ultraapps.com", `/${TOKEN}/members/welcome`)).toEqual({ kind: "preview", token: TOKEN, path: "/members/welcome" });
    expect(r("preview.ultraapps.com", `/${TOKEN}`)).toEqual({ kind: "preview", token: TOKEN, path: "/" });
    expect(r("preview.ultraapps.com", "/yoga/members/welcome")).toEqual({ kind: "not-found" });
  });

  it("serves *.localhost only when allowed (dev and tests), never in production", () => {
    expect(r("demo.localhost:3000", "/", false)).toEqual({ kind: "product" });
    expect(r("demo.localhost:3000", "/", true)).toEqual({ kind: "app", slug: "demo", path: "/" });
  });

  it("refuses trailing-dot hosts instead of guessing", () => {
    expect(r("yoga.ultraapps.com.")).toEqual({ kind: "not-found" });
    expect(r("preview.ultraapps.com.", `/${TOKEN}`)).toEqual({ kind: "not-found" });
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
