import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { SiteFrame, SiteSkeleton } from "@/components/site/SiteFrame";
import { PrimaryLink } from "@/components/site/Button";
import { canOpen } from "@/components/site/viewer";
import { siteContext, siteMetadata } from "@/lib/sites/context";
import { href } from "@/components/site/nav";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return siteMetadata(await siteContext((await params).slug), "Members");
}

const KIND: Record<string, string> = { post: "Read", download: "Open", link: "Open", video: "Watch" };

/** "Members only", or the one or two plans that open it ("Yearly only", "Basic or Pro only"). */
function lockLabel(spec: { plans: { id: string; name: string }[] }, required: string[]): string {
  const names = spec.plans.filter((p) => required.includes(p.id)).map((p) => p.name);
  if (names.length === 0 || names.length === spec.plans.length) return "Members only";
  return names.length <= 2 ? `${names.join(" or ")} only` : "Selected plans only";
}

async function Members({ params, searchParams }: Props) {
  const as = (await searchParams).as;
  const ctx = await siteContext((await params).slug, as);
  const { spec } = ctx.site;
  return (
    <SiteFrame spec={spec} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} draft={ctx.site.status !== "published"}>
      <div className="flex flex-col gap-8 py-16">
        <header className="flex flex-col gap-3">
          <h1 className="font-[family-name:var(--app-font-display)] text-[32px] font-semibold tracking-tight md:text-5xl">Members</h1>
          {ctx.viewer.kind === "member" ? (
            <p className="text-base text-[var(--app-muted)] md:text-xl">Everything included in your plan.</p>
          ) : ctx.viewer.kind === "lapsed" ? (
            <div role="status" className="flex flex-col items-start gap-4 rounded-[20px] bg-[var(--app-surface)] p-6">
              <p className="text-xl">Your membership has ended. Rejoin to open everything again.</p>
              <PrimaryLink href={href(ctx.nav, "/", "plans")}>Rejoin</PrimaryLink>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-4">
              <p className="text-base text-[var(--app-muted)] md:text-xl">Join to open everything below.</p>
              <PrimaryLink href={href(ctx.nav, "/", "plans")}>See plans</PrimaryLink>
            </div>
          )}
        </header>
        {spec.content.length === 0 ? (
          <div className="rounded-[20px] border border-dashed border-[var(--app-border)] p-12 text-center">
            <p className="text-xl font-semibold">Nothing here yet</p>
            <p className="mt-2 text-[var(--app-muted)]">New posts and downloads will appear here as soon as they’re added.</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--app-border)] border-y border-[var(--app-border)]">
            {spec.content.map((c) => {
              const open = canOpen(ctx.viewer, c.requiredPlanIds);
              return (
                <li key={c.id}>
                  <Link href={href(ctx.nav, `/members/${c.id}`)} className="flex min-h-16 items-center justify-between gap-4 py-4 hover:bg-[var(--app-surface)] md:px-2">
                    <span className="flex min-w-0 flex-col gap-1">
                      <span dir="auto" className="text-xl font-semibold">
                        {c.title}
                      </span>
                      {c.summary && (
                        <span dir="auto" className="text-[var(--app-muted)]">
                          {c.summary}
                        </span>
                      )}
                    </span>
                    <span className="flex max-w-[45%] shrink-0 items-center gap-2 text-end text-sm text-[var(--app-muted)]">
                      {open ? (
                        KIND[c.kind]
                      ) : (
                        <>
                          <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
                            <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
                            <path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.5" />
                          </svg>
                          {lockLabel(spec, c.requiredPlanIds)}
                        </>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </SiteFrame>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<SiteSkeleton />}>
      <Members {...props} />
    </Suspense>
  );
}
