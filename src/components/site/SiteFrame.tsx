import Link from "next/link";
import type { ReactNode } from "react";
import type { AppSpec } from "@/lib/spec/schema";
import { themeVars } from "@/lib/spec/theme";
import { BRAND } from "@/config/brand";
import { OfflineNotice } from "./OfflineNotice";
import { PrimaryLink } from "./Button";

type Props = { spec: AppSpec; base: string; preview: boolean; draft: boolean; children: ReactNode };

/** The shell of every generated app: its own colours and type, a header, a footer, nothing else. */
export function SiteFrame({ spec, base, preview, draft, children }: Props) {
  const mode = spec.brand.palette.mode === "dark" ? "dark" : "light";
  const vars = themeVars(spec.brand.palette.accent, mode, spec.brand.typePairing);
  const home = base || "/";
  return (
    <div style={vars as React.CSSProperties} className="flex min-h-dvh flex-col bg-[var(--app-bg)] font-[family-name:var(--app-font-body)] text-[var(--app-fg)]">
      {preview && (
        <p className="bg-[var(--app-fg)] px-4 py-2 text-center text-sm text-[var(--app-bg)]">
          Private preview{draft ? " of your draft" : ""}. This link expires soon.
        </p>
      )}
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--app-bg)] focus:px-4 focus:py-2">
        Skip to content
      </a>
      <header className="border-b border-[var(--app-border)]">
        <nav aria-label="Main" className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-6">
          <Link href={home} className="inline-flex min-h-11 items-center font-[family-name:var(--app-font-display)] text-lg font-semibold tracking-tight">
            {spec.brand.name}
          </Link>
          <div className="flex items-center gap-2">
            <Link href={`${base}/members`} className="inline-flex min-h-11 items-center rounded-full px-4 text-[var(--app-fg)] hover:bg-[var(--app-surface)]">
              Members
            </Link>
            <span className="hidden sm:inline-flex">
              <PrimaryLink href={`${base}/#plans`}>Join</PrimaryLink>
            </span>
          </div>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-6">
        {children}
      </main>
      <footer className="border-t border-[var(--app-border)]">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-2 px-6 py-8 text-sm text-[var(--app-muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>{spec.brand.tagline || spec.brand.name}</span>
          <a href={`${BRAND.productUrl}/?ref=badge`} className="inline-flex min-h-11 items-center hover:text-[var(--app-fg)]" rel="noopener">
            Built with {BRAND.name}
          </a>
        </div>
      </footer>
      <OfflineNotice />
    </div>
  );
}

/** What a page looks like while it loads: the same layout, quietly blank. */
export function SiteSkeleton() {
  return (
    <div className="flex min-h-dvh flex-col bg-[var(--background)]" aria-busy="true" aria-label="Loading">
      <div className="h-16 border-b border-[var(--border)]" />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-6 py-24">
        <div className="h-10 w-3/4 animate-pulse rounded-lg bg-[var(--muted)] motion-reduce:animate-none" />
        <div className="h-6 w-1/2 animate-pulse rounded-lg bg-[var(--muted)] motion-reduce:animate-none" />
        <div className="h-11 w-32 animate-pulse rounded-full bg-[var(--muted)] motion-reduce:animate-none" />
      </div>
    </div>
  );
}
