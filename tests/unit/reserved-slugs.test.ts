import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALWAYS_PATTERN, BIG_BRAND_PATTERN, DRAFT_PATTERN, JOINED_PATTERN, RESERVED_SLUGS, RISKY_WORD_PATTERN, ULTRA_PATTERN, isReservedSlug } from "@/config/reserved-slugs";

// The live definition is the newest migration that (re)defines the function.
const sql = readFileSync(resolve(import.meta.dirname, "../../supabase/migrations/20261127020000_m3_drafts.sql"), "utf8");
const fn = sql.slice(sql.indexOf("create or replace function public.is_reserved_slug"), sql.indexOf("-- end is_reserved_slug"));

describe("reserved slugs: TypeScript and SQL agree", () => {
  it("same reserved list", () => {
    const list = [...fn.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(list).toEqual([...RESERVED_SLUGS]);
  });

  it("same patterns", () => {
    for (const p of [ULTRA_PATTERN, ALWAYS_PATTERN, JOINED_PATTERN, BIG_BRAND_PATTERN, RISKY_WORD_PATTERN, DRAFT_PATTERN]) expect(fn).toContain(`s ~ '${p}'`);
  });

  it("blocks impersonation and allows ordinary names", () => {
    for (const s of ["preview", "admin", "ultra", "getultra", "ultrapay", "ultraapps", "myultra", "ultra-pay", "pay-ultra", "u1tra-login", "stripe-billing", "password-reset", "apple-support", "google-account", "ultraverify", "ultrabilling", "ultrasecure", "ultraaccount", "ultraadmin", "ultrasignin", "loginultra", "paypallogin", "stripebilling", "draft-0123"]) {
      expect(isReservedSlug(s), s).toBe(true);
    }
    for (const s of ["yoga-club", "bakery", "pinkapron", "ultrasound-clinic", "apple-orchard", "reset-fitness", "support-group", "meta-yoga", "pinstripe-tailors", "ultrasonic-labs", "drafthouse", "my-draft"]) {
      expect(isReservedSlug(s), s).toBe(false);
    }
  });
});
