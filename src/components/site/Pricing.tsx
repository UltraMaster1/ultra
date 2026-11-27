import type { Plan } from "@/lib/spec/schema";
import { isPlaceholder } from "@/lib/spec/schema";
import { formatUsd } from "@/lib/money";
import { PlaceholderChip } from "./Placeholder";
import { PrimaryLink, SecondaryLink } from "./Button";
import { href, type Nav } from "./nav";
import type { Viewer } from "./viewer";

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

/** The button verb fits who is looking: new visitors join, members switch, lapsed members rejoin. */
export function joinLabel(viewer: Viewer, planName: string): string {
  return viewer.kind === "member" ? `Switch to ${planName}` : viewer.kind === "lapsed" ? `Rejoin ${planName}` : `Join ${planName}`;
}

// 1 plan: one readable card. 2 or 4: a balanced 2-up (2×2). 3: three across on wide screens.
const GRID: Record<number, string> = { 1: "max-w-md", 2: "md:grid-cols-2", 3: "md:grid-cols-2 lg:grid-cols-3", 4: "md:grid-cols-2" };

type Props = { plans: Plan[]; nav: Nav; viewer: Viewer; preview: boolean; headingLevel?: 2 | 3 };

export function PricingCards({ plans, nav, viewer, preview, headingLevel = 3 }: Props) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className={`grid gap-4 ${GRID[plans.length] ?? "md:grid-cols-2"}`}>
      {plans.map((plan, i) => {
        const Cta = i === plans.length - 1 ? PrimaryLink : SecondaryLink;
        return (
          <li key={plan.id} className="flex min-w-0 flex-col gap-6 rounded-[20px] border border-[var(--app-border)] bg-[var(--app-bg)] p-6 md:p-8">
            <div className="flex flex-col gap-3">
              <H dir="auto" className="text-xl font-semibold">
                {plan.name}
              </H>
              <PlanPrice plan={plan} preview={preview} />
            </div>
            {plan.features.length > 0 && (
              <ul className="flex flex-col gap-2 text-[var(--app-fg)]">
                {plan.features.map((f, j) => (
                  <li key={j} dir="auto" className="flex gap-3">
                    <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0 text-[var(--app-accent)]" aria-hidden>
                      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <span className="min-w-0">{f}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-auto">
              <Cta href={href(nav, `/join/${plan.id}`)}>{joinLabel(viewer, plan.name)}</Cta>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
