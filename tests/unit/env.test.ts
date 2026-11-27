import { describe, expect, it } from "vitest";
import { parseServerEnv } from "@/env";

const valid = {
  SUPABASE_URL: "https://abc.supabase.co",
  SUPABASE_ANON_KEY: "anon-key-0123456789abcdef",
  SUPABASE_SERVICE_ROLE_KEY: "service-key-0123456789abcdef",
  SEND_EMAIL_HOOK_SECRET: "v1,whsec_abc",
  RESEND_API_KEY: "re_123",
};

describe("server env", () => {
  it("parses valid values with defaults", () => {
    const env = parseServerEnv({ ...valid, ADMIN_USER_IDS: " a, b ,," });
    expect(env.ROOT_DOMAIN).toBe("getultra.com");
    expect(env.APPS_DOMAIN).toBe("ultraapps.com");
    expect(env.ADMIN_USER_IDS).toEqual(["a", "b"]);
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
});
