import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/env";

const valid = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_ANON_KEY: "anon-key-0123456789abcdef",
  SUPABASE_SERVICE_ROLE_KEY: "service-key-0123456789abcdef",
  SEND_EMAIL_HOOK_SECRET: `v1,whsec_${Buffer.alloc(32, 7).toString("base64")}`,
  RESEND_API_KEY: "re_123",
  PREVIEW_SIGNING_SECRET: "x".repeat(32),
};

describe("server env", () => {
  it("parses valid values with defaults", () => {
    const id = "6f1c1f3e-7d1a-4c55-9a44-2b0d1f2e3a4b";
    const env = parseServerEnv({ ...valid, ADMIN_USER_IDS: ` ${id} ,,` });
    expect(env.ROOT_DOMAIN).toBe("getultra.com");
    expect(env.APPS_DOMAIN).toBe("ultraapps.com");
    expect(env.ADMIN_USER_IDS).toEqual([id]);
  });

  it("lowercases domains and strips a trailing dot", () => {
    const env = parseServerEnv({ ...valid, ROOT_DOMAIN: "GetUltra.COM.", APPS_DOMAIN: "UltraApps.com" });
    expect([env.ROOT_DOMAIN, env.APPS_DOMAIN]).toEqual(["getultra.com", "ultraapps.com"]);
  });

  it("requires both domains in production", () => {
    expect(() => parseServerEnv({ ...valid, NODE_ENV: "production" })).toThrow(/ROOT_DOMAIN, APPS_DOMAIN/);
  });

  it("refuses an empty or short email hook secret", () => {
    expect(() => parseServerEnv({ ...valid, SEND_EMAIL_HOOK_SECRET: "v1,whsec_" })).toThrow(/SEND_EMAIL_HOOK_SECRET/);
    expect(() => parseServerEnv({ ...valid, SEND_EMAIL_HOOK_SECRET: "v1,whsec_dGVzdA==" })).toThrow(/SEND_EMAIL_HOOK_SECRET/);
    expect(() => parseServerEnv({ ...valid, SEND_EMAIL_HOOK_SECRET: `v1,whsec_${Buffer.alloc(24, 1).toString("base64")}` })).not.toThrow();
  });

  it("refuses admin ids that are not UUIDs", () => {
    expect(() => parseServerEnv({ ...valid, ADMIN_USER_IDS: "me" })).toThrow(/ADMIN_USER_IDS/);
  });

  it("names missing variables without printing any values", () => {
    try {
      parseServerEnv({ ...valid, SUPABASE_SERVICE_ROLE_KEY: undefined, RESEND_API_KEY: "secret-but-wrong" });
      throw new Error("should have thrown");
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain("SUPABASE_SERVICE_ROLE_KEY");
      expect(msg).toContain("RESEND_API_KEY");
      expect(msg).not.toContain("secret-but-wrong");
    }
  });

  it("refuses test-only switches on a real deploy", () => {
    for (const k of ["ULTRA_FIXTURES", "ALLOW_LOCALHOST_APPS", "ULTRA_TEST_MODE"]) {
      expect(() => parseServerEnv({ ...valid, VERCEL_ENV: "production", [k]: "1" })).toThrow(k);
      expect(() => parseServerEnv({ ...valid, VERCEL_ENV: "preview", [k]: "1" })).toThrow(k);
      expect(() => parseServerEnv({ ...valid, [k]: "1" })).not.toThrow();
    }
  });
});
