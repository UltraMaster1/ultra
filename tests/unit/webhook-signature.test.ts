import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isAllowedRedirect, verifyStandardWebhook } from "@/lib/webhook-signature";

const rawKey = Buffer.from("super-secret-test-key-0123456789");
const secret = `v1,whsec_${rawKey.toString("base64")}`;
const now = 1_800_000_000;
const sign = (id: string, ts: string, body: string, key = rawKey) =>
  `v1,${createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64")}`;

describe("verifyStandardWebhook", () => {
  const body = '{"hello":"world"}';
  const ts = String(now);

  it("accepts a correct signature", () => {
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: ts, signatureHeader: sign("msg_1", ts, body), body, nowSeconds: now })).toBe(true);
  });

  it("accepts when one of several signatures matches (key rotation)", () => {
    const header = `v1,AAAA ${sign("msg_1", ts, body)}`;
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: ts, signatureHeader: header, body, nowSeconds: now })).toBe(true);
  });

  it("rejects a tampered body, id, timestamp or wrong key", () => {
    const good = sign("msg_1", ts, body);
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: ts, signatureHeader: good, body: body + " ", nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "msg_2", timestamp: ts, signatureHeader: good, body, nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: String(now + 1), signatureHeader: good, body, nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: ts, signatureHeader: sign("msg_1", ts, body, Buffer.from("other")), body, nowSeconds: now })).toBe(false);
  });

  it("rejects stale or future timestamps (replay)", () => {
    const old = String(now - 301);
    expect(verifyStandardWebhook({ secret, id: "m", timestamp: old, signatureHeader: sign("m", old, body), body, nowSeconds: now })).toBe(false);
    const future = String(now + 301);
    expect(verifyStandardWebhook({ secret, id: "m", timestamp: future, signatureHeader: sign("m", future, body), body, nowSeconds: now })).toBe(false);
  });

  it("rejects a valid signature with junk appended (malleability)", () => {
    const good = sign("msg_1", ts, body);
    expect(verifyStandardWebhook({ secret, id: "msg_1", timestamp: ts, signatureHeader: good + "!!!", body, nowSeconds: now })).toBe(false);
  });

  it("rejects missing headers and junk", () => {
    expect(verifyStandardWebhook({ secret, id: null, timestamp: ts, signatureHeader: "v1,x", body, nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "m", timestamp: "abc", signatureHeader: "v1,x", body, nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "m", timestamp: ts, signatureHeader: "v2,abc", body, nowSeconds: now })).toBe(false);
    expect(verifyStandardWebhook({ secret, id: "m", timestamp: ts, signatureHeader: "", body, nowSeconds: now })).toBe(false);
  });
});

describe("isAllowedRedirect", () => {
  const ok = (u: string) => isAllowedRedirect(u, "getultra.com", "ultraapps.com");

  it("allows our root domain and well-formed app subdomains over https", () => {
    expect(ok("https://getultra.com/app")).toBe(true);
    expect(ok("https://yoga-club.ultraapps.com/welcome")).toBe(true);
  });

  it("blocks everything else", () => {
    for (const u of [
      "http://getultra.com/app",
      "https://evil.com",
      "https://getultra.com.evil.com",
      "https://evilgetultra.com",
      "https://ultraapps.com",
      "https://a.b.ultraapps.com",
      "https://user:pass@getultra.com",
      "https://getultra.com:8443",
      "javascript:alert(1)",
      "not a url",
      "https://-bad.ultraapps.com",
      "https://preview.ultraapps.com/x",
      "https://www.ultraapps.com",
      "https://admin.ultraapps.com",
      "https://ultra.ultraapps.com",
    ]) expect(ok(u), u).toBe(false);
  });

  it("normalises case and trailing dots in the host the URL parser gives us", () => {
    expect(ok("https://GETULTRA.COM/app")).toBe(true);
    expect(ok("https://getultra.com./app")).toBe(false);
  });

  it("restricts an app's emails to that app only", () => {
    expect(isAllowedRedirect("https://yoga.ultraapps.com/auth/callback", "getultra.com", "ultraapps.com", "yoga")).toBe(true);
    expect(isAllowedRedirect("https://evil.ultraapps.com/auth/callback", "getultra.com", "ultraapps.com", "yoga")).toBe(false);
    expect(isAllowedRedirect("https://getultra.com/app", "getultra.com", "ultraapps.com", "yoga")).toBe(false);
  });
});
