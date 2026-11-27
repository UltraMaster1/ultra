import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PLANS } from "@/config/plans";

// The database enforces app limits from public.plan_limits; it must match src/config/plans.ts exactly.
describe("plan limits in the database match plans.ts", () => {
  it("seed row per plan with the same max_apps", () => {
    const sql = readFileSync(resolve(import.meta.dirname, "../../supabase/migrations/20261127000000_init.sql"), "utf8");
    const seed = sql.match(/insert into public\.plan_limits \(plan_id, max_apps\) values (.+);/)?.[1] ?? "";
    const rows = Object.fromEntries([...seed.matchAll(/\('(\w+)', (\w+)\)/g)].map((m) => [m[1], m[2] === "null" ? null : Number(m[2])]));
    expect(rows).toEqual(Object.fromEntries(PLANS.map((p) => [p.id, p.maxApps])));
  });
});
