// Money is always integer minor units (cents). No floats touch an amount.

/** Stripe's largest single charge in USD: $999,999.99. */
export const MAX_CENTS = 99_999_999;

export function assertCents(n: number): void {
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_CENTS) throw new RangeError(`Not a valid cent amount: ${n}`);
}

/** Ultra's platform fee on a sale, rounded down so we never take more than the stated rate. */
export function platformFeeCents(amountCents: number, feeBps: number): number {
  assertCents(amountCents);
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) throw new RangeError(`Bad fee bps: ${feeBps}`);
  return Math.floor((amountCents * feeBps) / 10_000);
}

/** "$1,234.50" style display for USD cents. Display only, never used in math. */
export function formatUsd(cents: number): string {
  assertCents(cents);
  const dollars = Math.floor(cents / 100);
  const rest = cents % 100;
  const whole = dollars.toLocaleString("en-US");
  return rest === 0 ? `$${whole}` : `$${whole}.${String(rest).padStart(2, "0")}`;
}

/**
 * Total monthly cost of a plan at a given monthly sales volume: subscription + platform fee.
 * Sales volume is a monthly total (many charges), so it is bounded separately from one charge.
 */
export function monthlyCostCents(subscriptionCents: number, salesCents: number, feeBps: number): number {
  assertCents(subscriptionCents);
  if (!Number.isSafeInteger(salesCents) || salesCents < 0 || salesCents > 1_000_000_000_00) {
    throw new RangeError(`Not a valid monthly sales amount: ${salesCents}`);
  }
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) throw new RangeError(`Bad fee bps: ${feeBps}`);
  return subscriptionCents + Math.floor((salesCents * feeBps) / 10_000);
}
