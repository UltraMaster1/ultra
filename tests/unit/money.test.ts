import { describe, expect, it } from "vitest";
import { formatUsd, monthlyCostCents, platformFeeCents } from "@/lib/money";

describe("money", () => {
  it("rounds the platform fee down, never over-charging", () => {
    expect(platformFeeCents(1999, 200)).toBe(39); // 39.98 → 39
    expect(platformFeeCents(100, 500)).toBe(5);
    expect(platformFeeCents(1, 100)).toBe(0);
    expect(platformFeeCents(0, 500)).toBe(0);
  });

  it("is exact on large amounts", () => {
    expect(platformFeeCents(9_999_999_99, 100)).toBe(9_999_999);
  });

  it("refuses floats, negatives and bad rates", () => {
    expect(() => platformFeeCents(10.5, 100)).toThrow();
    expect(() => platformFeeCents(-1, 100)).toThrow();
    expect(() => platformFeeCents(100, 10_001)).toThrow();
    expect(() => platformFeeCents(100, 1.5)).toThrow();
    expect(() => platformFeeCents(Number.MAX_SAFE_INTEGER + 1, 1)).toThrow();
  });

  it("formats USD for display", () => {
    expect(formatUsd(0)).toBe("$0");
    expect(formatUsd(2900)).toBe("$29");
    expect(formatUsd(123450)).toBe("$1,234.50");
    expect(formatUsd(5)).toBe("$0.05");
  });

  it("adds subscription and fee into a monthly cost", () => {
    expect(monthlyCostCents(2900, 100_000, 200)).toBe(4900);
  });
});
