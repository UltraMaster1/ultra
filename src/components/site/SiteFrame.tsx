import Link from "next/link";
import type { ReactNode } from "react";
import type { AppSpec } from "@/lib/spec/schema";
import { themeVars } from "@/lib/spec/theme";
import { BRAND } from "@/config/brand";
import { OfflineNotice } from "./OfflineNotice";
import { SecondaryLink } from "./Button";
import { href, type Nav } from "./nav";
import type { Viewer } from "./viewer";

type Props = { spec: AppSpec; nav: Nav; viewer: Viewer; preview: boolean; draft: boolean; children: ReactNode };

/** The shell of every generated app: its own colours and type, a header, a footer, nothing else. */
export function SiteFrame({ spec, nav, viewer, preview, draft, children }: Props) {
  const vars = themeVars(spec.brand.palette.accent, spec.brand.palette.mode, spec.brand.typePairing);
  return (
    <div
      style={vars as React.CSSProperties}
      className="flex min-h-dvh flex-col bg-[var(--app-bg)] font-[family-name:var(--app-font-body)] text-[var(--app-fg)] [overflow-wrap:anywhere]"
    >
      {preview && (
        <p className="bg-[var(--app-fg)] px-4 py-2 text-center text-sm text-[var(--app-bg)]">
          Private preview{draft ? " of your draft" : ""}. This link expires soon.
        </p>
      )}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--app-bg)] focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-[var(--app-border)]">
        <nav aria-label="Main" className="mx-auto flex min-h-16 w-full max-w-5xl items-center justify-between gap-4 px-6 py-2">
          <Link
            href={href(nav, "/")}
            dir="auto"
            className="inline-flex min-h-11 min-w-0 items-center py-1 font-[family-name:var(--app-font-display)] text-xl font-semibold leading-tight tracking-tight"
          >
            <span className="line-clamp-2">{spec.brand.name}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link href={href(nav, "/members")} className="inline-flex min-h-11 items-center rounded-full px-4 text-[var(--app-fg)] hover:bg-[var(--app-surface)]">
              Members
            </Link>
            {viewer.kind !== "member" && (
              <span className="hidden sm:inline-flex">
                <SecondaryLink href={href(nav, "/", "plans")}>{viewer.kind === "lapsed" ? "Rejoin" : "Join"}</SecondaryLink>
              </span>
            )}
          </div>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6">
        {children}
      </main>
      <footer className="border-t border-[var(--app-border)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-8 text-sm text-[var(--app-muted)] sm:flex-row sm:items-center sm:justify-between">
          {spec.brand.tagline ? <span dir="auto">{spec.brand.tagline}</span> : <span />}
          <a href={`${BRAND.productUrl}/?ref=badge`} className="inline-flex min-h-11 items-center hover:text-[var(--app-fg)]" rel="noopener">
            Built with {BRAND.name}
          </a>
        </div>
      </footer>
      <OfflineNotice />
    </div>
  );
}

/** What a page looks like while it loads: the same layout, quietly blank, in neutral greys. */
export function SiteSkeleton() {
  const block = "animate-pulse rounded-lg bg-neutral-200 motion-reduce:animate-none dark:bg-neutral-800";
  return (
    <div className="flex min-h-dvh flex-col bg-white dark:bg-neutral-950" aria-busy="true" aria-label="Loading">
      <div className="h-16 border-b border-neutral-200 dark:border-neutral-800" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-24">
        <div className={`h-10 w-3/4 ${block}`} />
        <div className={`h-6 w-1/2 ${block}`} />
        <div className={`h-11 w-32 rounded-full ${block}`} />
      </div>
    </div>
  );
}
