import { describe, expect, it } from "vitest";
import { resendRequest, resolveAuthRedirect } from "@/lib/auth-redirect";

const domains = { rootDomain: "getultra.com", appsDomain: "ultraapps.com" };
const published = new Set(["yoga"]);
const lookup = async (slug: string) => published.has(slug);

describe("resolveAuthRedirect", () => {
  it("keeps the root domain and published apps", async () => {
    expect(await resolveAuthRedirect("https://getultra.com/app/x", domains, lookup)).toBe("https://getultra.com/app/x");
    expect(await resolveAuthRedirect("https://yoga.ultraapps.com/auth/callback", domains, lookup)).toBe("https://yoga.ultraapps.com/auth/callback");
  });

  it("sends unregistered or unpublished app addresses to the dashboard", async () => {
    expect(await resolveAuthRedirect("https://nobody.ultraapps.com/auth/callback", domains, lookup)).toBe("https://getultra.com/app");
  });

  it("never asks the database about foreign or reserved hosts", async () => {
    let asked = 0;
    const counting = async (s: string) => (asked++, published.has(s));
    for (const u of ["https://evil.com", "https://preview.ultraapps.com", "http://yoga.ultraapps.com"]) {
      expect(await resolveAuthRedirect(u, domains, counting), u).toBe("https://getultra.com/app");
    }
    expect(asked).toBe(0);
  });
});

describe("resendRequest", () => {
  it("sends one idempotency key per delivery and recipient", () => {
    const req = resendRequest({ to: "a@x.test", subject: "S", text: "T" }, "msg_1", { apiKey: "re_k", from: "Ultra <hi@getultra.com>" });
    const h = req.headers as Record<string, string>;
    expect(h["Idempotency-Key"]).toMatch(/^msg_1:[0-9a-f]{16}:a@x\.test$/);
    expect(h.Authorization).toBe("Bearer re_k");
    expect(JSON.parse(String(req.body))).toEqual({ from: "Ultra <hi@getultra.com>", to: ["a@x.test"], subject: "S", text: "T" });
  });

  it("same content keeps the key; changed content changes it", () => {
    const cfg = { apiKey: "k", from: "f" };
    const key = (text: string) => (resendRequest({ to: "a@x.test", subject: "S", text }, "msg_1", cfg).headers as Record<string, string>)["Idempotency-Key"];
    expect(key("one")).toBe(key("one"));
    expect(key("one")).not.toBe(key("two"));
  });

  it("keeps the key within Resend's 256-character limit", () => {
    const req = resendRequest({ to: `${"a".repeat(250)}@x.test`, subject: "S", text: "T" }, "msg_1", { apiKey: "k", from: "f" });
    expect((req.headers as Record<string, string>)["Idempotency-Key"]!.length).toBeLessThanOrEqual(256);
  });
});
