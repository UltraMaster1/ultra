import { describe, expect, it } from "vitest";
import { PLANS, planById } from "@/config/plans";
import { monthlyCostCents } from "@/lib/money";

describe("plans config", () => {
  it("has exactly one recommended plan", () => {
    expect(PLANS.filter((p) => p.recommended)).toHaveLength(1);
  });

  it("uses integer cents and sane fees", () => {
    for (const p of PLANS) {
      expect(Number.isInteger(p.monthlyCents) && Number.isInteger(p.yearlyCents)).toBe(true);
      expect(p.platformFeeBps).toBeGreaterThanOrEqual(0);
      expect(p.platformFeeBps).toBeLessThanOrEqual(1000);
      expect(p.features.length).toBeLessThanOrEqual(5);
    }
  });

  it("yearly is exactly ten months (two free)", () => {
    for (const p of PLANS) expect(p.yearlyCents).toBe(p.monthlyCents * 10);
  });

  it("higher plans always have a lower fee and more credits", () => {
    for (let i = 1; i < PLANS.length; i++) {
      expect(PLANS[i]!.platformFeeBps).toBeLessThan(PLANS[i - 1]!.platformFeeBps);
      expect(PLANS[i]!.aiCreditsPerMonth).toBeGreaterThan(PLANS[i - 1]!.aiCreditsPerMonth);
    }
  });

  it("every paid plan becomes the cheapest at some sales volume", () => {
    // Otherwise the fee calculator would never recommend it, and the plan would be pointless.
    const volumes = [0, 50_000, 100_000, 200_000, 500_000, 1_000_000, 5_000_000];
    const winners = new Set(
      volumes.map((v) => PLANS.reduce((best, p) =>
        monthlyCostCents(p.monthlyCents, v, p.platformFeeBps) < monthlyCostCents(best.monthlyCents, v, best.platformFeeBps) ? p : best,
      ).id),
    );
    expect([...winners].sort()).toEqual(["builder", "free", "pro"]);
  });

  it("looks plans up by id", () => {
    expect(planById("pro").name).toBe("Pro");
  });
});
