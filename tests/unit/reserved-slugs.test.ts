import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAND_PATTERN, RESERVED_SLUGS, SENSITIVE_WORD_PATTERN, isReservedSlug } from "@/config/reserved-slugs";

const sql = readFileSync(resolve(import.meta.dirname, "../../supabase/migrations/20261127000000_init.sql"), "utf8");
const fn = sql.slice(sql.indexOf("create function public.is_reserved_slug"), sql.indexOf("alter table public.apps add constraint apps_slug_not_reserved"));

describe("reserved slugs: TypeScript and SQL agree", () => {
  it("same reserved list", () => {
    const list = [...fn.matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(list).toEqual([...RESERVED_SLUGS]);
  });

  it("same patterns", () => {
    expect(fn).toContain(`s ~ '${BRAND_PATTERN}'`);
    expect(fn).toContain(`s ~ '${SENSITIVE_WORD_PATTERN}'`);
  });

  it("blocks impersonation and allows ordinary names", () => {
    for (const s of ["preview", "admin", "getultra", "stripe-billing", "apple-support"]) expect(isReservedSlug(s), s).toBe(true);
    for (const s of ["yoga-club", "bakery", "pinkapron"]) expect(isReservedSlug(s), s).toBe(false);
  });
});
