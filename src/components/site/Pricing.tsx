import type { Plan } from "@/lib/spec/schema";
import { isPlaceholder } from "@/lib/spec/schema";
import { formatUsd } from "@/lib/money";
import { PlaceholderChip } from "./Placeholder";
import { PrimaryLink, SecondaryLink } from "./Button";

const INTERVAL: Record<Plan["interval"], string> = { month: "a month", year: "a year", one_time: "once" };

export function PlanPrice({ plan, preview }: { plan: Plan; preview: boolean }) {
  if (isPlaceholder(plan.price)) {
    return preview ? <PlaceholderChip value={plan.price} preview /> : <span className="text-[var(--app-muted)]">Price coming soon</span>;
  }
  return (
    <span className="flex items-baseline gap-2">
      <span className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold tabular-nums leading-none">{formatUsd(plan.price.amountCents)}</span>
      <span className="text-[var(--app-muted)]">{INTERVAL[plan.interval]}</span>
    </span>
  );
}

export function PricingCards({ plans, base, preview, headingLevel = 3 }: { plans: Plan[]; base: string; preview: boolean; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className={`grid gap-4 ${plans.length > 1 ? "md:grid-cols-2" : ""} ${plans.length > 2 ? "lg:grid-cols-3" : ""}`}>
      {plans.map((plan, i) => (
        <li key={plan.id} className="flex flex-col gap-6 rounded-[20px] border border-[var(--app-border)] bg-[var(--app-bg)] p-6 md:p-8">
          <div className="flex flex-col gap-3">
            <H className="text-xl font-semibold">{plan.name}</H>
            <PlanPrice plan={plan} preview={preview} />
          </div>
          {plan.features.length > 0 && (
            <ul className="flex flex-col gap-2 text-[var(--app-fg)]">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-3">
                  <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0 text-[var(--app-accent)]" aria-hidden>
                    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                  {f}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto">
            {i === plans.length - 1 ? (
              <PrimaryLink href={`${base}/join/${plan.id}`}>Join {plan.name}</PrimaryLink>
            ) : (
              <SecondaryLink href={`${base}/join/${plan.id}`}>Join {plan.name}</SecondaryLink>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
