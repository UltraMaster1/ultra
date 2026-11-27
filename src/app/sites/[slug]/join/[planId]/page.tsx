import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteFrame, SiteSkeleton } from "@/components/site/SiteFrame";
import { PlanPrice } from "@/components/site/Pricing";
import { siteContext, siteMetadata } from "@/lib/sites/context";

type Props = { params: Promise<{ slug: string; planId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return siteMetadata(await siteContext((await params).slug), "Join");
}

// Checkout is connected in M4 (Stripe). Until an app has payments switched on, this page says so
// plainly instead of pretending to take a payment.
async function Join({ params }: Props) {
  const { slug, planId } = await params;
  const ctx = await siteContext(slug);
  const plan = ctx.site.spec.plans.find((p) => p.id === planId);
  if (!plan) notFound();
  return (
    <SiteFrame spec={ctx.site.spec} base={ctx.base} preview={ctx.preview} draft={ctx.site.status !== "published"}>
      <div className="mx-auto flex max-w-md flex-col gap-6 py-16">
        <h1 className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold tracking-tight">Join {plan.name}</h1>
        <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--app-border)] p-6">
          <PlanPrice plan={plan} preview={ctx.preview} />
          <p className="text-[var(--app-muted)]">{ctx.site.spec.brand.name}</p>
        </div>
        <div role="status" className="flex flex-col gap-2 rounded-[20px] bg-[var(--app-surface)] p-6">
          <p className="text-lg font-medium">Payments aren’t switched on yet</p>
          <p className="text-[var(--app-muted)]">{ctx.site.spec.brand.name} hasn’t opened sign-ups yet. Please check back soon.</p>
        </div>
        <Link href={`${ctx.base}/#plans`} className="inline-flex min-h-11 items-center text-[var(--app-muted)] hover:text-[var(--app-fg)]">
          ← Back to plans
        </Link>
      </div>
    </SiteFrame>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<SiteSkeleton />}>
      <Join {...props} />
    </Suspense>
  );
}
