// Money is always integer minor units (cents). No floats touch an amount.

export function assertCents(n: number): void {
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(`Not a valid cent amount: ${n}`);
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

/** Total monthly cost of a plan at a given monthly sales volume: subscription + platform fee. */
export function monthlyCostCents(subscriptionCents: number, salesCents: number, feeBps: number): number {
  assertCents(subscriptionCents);
  return subscriptionCents + platformFeeCents(salesCents, feeBps);
}
