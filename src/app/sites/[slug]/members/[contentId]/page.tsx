import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteFrame, SiteSkeleton } from "@/components/site/SiteFrame";
import { PricingCards } from "@/components/site/Pricing";
import { canOpen } from "@/components/site/viewer";
import { RichText } from "@/lib/spec/rich-text";
import { getGatedBody } from "@/lib/sites/get-site";
import { siteContext, siteMetadata } from "@/lib/sites/context";
import { href } from "@/components/site/nav";

type Props = {
  params: Promise<{ slug: string; contentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, contentId } = await params;
  const ctx = await siteContext(slug);
  const item = ctx.site.spec.content.find((c) => c.id === contentId);
  return siteMetadata(ctx, item?.title ?? "Not found");
}

async function Content({ params, searchParams }: Props) {
  const { slug, contentId } = await params;
  const ctx = await siteContext(slug, (await searchParams).as);
  const item = ctx.site.spec.content.find((c) => c.id === contentId);
  if (!item) notFound();

  const open = canOpen(ctx.viewer, item.requiredPlanIds);
  // The body is fetched only for someone allowed to see it: it never reaches the page otherwise.
  const body = open ? await getGatedBody(slug, item.id) : null;
  const plans = item.requiredPlanIds.length ? ctx.site.spec.plans.filter((p) => item.requiredPlanIds.includes(p.id)) : ctx.site.spec.plans;

  return (
    <SiteFrame spec={ctx.site.spec} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} draft={ctx.site.status !== "published"}>
      <article className="mx-auto flex max-w-[70ch] flex-col gap-6 py-16">
        <Link href={href(ctx.nav, "/members")} className="inline-flex min-h-11 items-center text-[var(--app-muted)] hover:text-[var(--app-fg)]">
          <span aria-hidden>←</span>&nbsp;Members
        </Link>
        <h1 dir="auto" className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold leading-tight tracking-tight md:text-5xl">
          {item.title}
        </h1>
        {open ? (
          <>
            {item.kind === "video" && item.video && (
              <div className="aspect-video overflow-hidden rounded-[20px] bg-[var(--app-surface)]">
                <iframe
                  title={item.title}
                  src={item.video.provider === "youtube" ? `https://www.youtube-nocookie.com/embed/${item.video.id}` : `https://player.vimeo.com/video/${item.video.id}?dnt=1`}
                  className="size-full"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                  allow="fullscreen; picture-in-picture"
                />
              </div>
            )}
            <div className="text-base leading-relaxed md:text-xl">
              {body ? <RichText source={body} /> : <p className="text-[var(--app-muted)]">This post doesn’t have any words yet.</p>}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-6">
            {item.summary && <p className="text-base text-[var(--app-muted)] md:text-xl">{item.summary}</p>}
            <div role="status" className="flex flex-col gap-2 rounded-[20px] bg-[var(--app-surface)] p-6">
              <p className="text-xl font-semibold">
                {ctx.viewer.kind === "member" ? "This is part of a different plan." : ctx.viewer.kind === "lapsed" ? "Your membership has ended." : "This is for members."}
              </p>
              <p className="text-[var(--app-muted)]">
                {ctx.viewer.kind === "member" ? "Switch plans to open it." : "Join below to open it, along with everything else."}
              </p>
            </div>
            <PricingCards plans={plans} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} headingLevel={2} />
          </div>
        )}
      </article>
    </SiteFrame>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<SiteSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}
