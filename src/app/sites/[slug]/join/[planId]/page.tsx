import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteFrame, SiteSkeleton } from "@/components/site/SiteFrame";
import { PlanPrice, joinLabel } from "@/components/site/Pricing";
import { siteContext, siteMetadata } from "@/lib/sites/context";
import { href } from "@/components/site/nav";

type Props = {
  params: Promise<{ slug: string; planId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return siteMetadata(await siteContext((await params).slug), "Join");
}

// Checkout is connected in M4 (Stripe). Until an app has payments switched on, this page says so
// plainly instead of pretending to take a payment.
async function Join({ params, searchParams }: Props) {
  const { slug, planId } = await params;
  const ctx = await siteContext(slug, (await searchParams).as);
  const plan = ctx.site.spec.plans.find((p) => p.id === planId);
  if (!plan) notFound();
  return (
    <SiteFrame spec={ctx.site.spec} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} draft={ctx.site.status !== "published"}>
      <div className="mx-auto flex max-w-md flex-col gap-6 py-16">
        <h1 dir="auto" className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold tracking-tight">
          {joinLabel(ctx.viewer, plan.name)}
        </h1>
        <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--app-border)] p-6">
          <PlanPrice plan={plan} preview={ctx.preview} />
          <p className="text-[var(--app-muted)]">{ctx.site.spec.brand.name}</p>
        </div>
        <div role="status" className="flex flex-col gap-2 rounded-[20px] bg-[var(--app-surface)] p-6">
          <p className="text-xl font-semibold">Payments aren’t switched on yet</p>
          <p className="text-[var(--app-muted)]">{ctx.site.spec.brand.name} hasn’t opened sign-ups yet. Please check back soon.</p>
        </div>
        <Link href={href(ctx.nav, "/", "plans")} className="inline-flex min-h-11 items-center text-[var(--app-muted)] hover:text-[var(--app-fg)]">
          <span aria-hidden>←</span>&nbsp;Back to plans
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
