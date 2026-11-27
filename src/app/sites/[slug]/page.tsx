import { Suspense } from "react";
import type { Metadata } from "next";
import { SiteFrame, SiteSkeleton } from "@/components/site/SiteFrame";
import { Sections } from "@/components/site/Sections";
import { siteContext, siteMetadata } from "@/lib/sites/context";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return siteMetadata(await siteContext((await params).slug));
}

async function Home({ params, searchParams }: Props) {
  const ctx = await siteContext((await params).slug, (await searchParams).as);
  return (
    <SiteFrame spec={ctx.site.spec} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} draft={ctx.site.status !== "published"}>
      <Sections spec={ctx.site.spec} nav={ctx.nav} viewer={ctx.viewer} preview={ctx.preview} />
    </SiteFrame>
  );
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<SiteSkeleton />}>
      <Home {...props} />
    </Suspense>
  );
}
