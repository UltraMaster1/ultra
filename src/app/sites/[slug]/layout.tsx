import { Suspense } from "react";
import type { Viewport } from "next";
import { lookupSite } from "@/lib/sites/registry";
import { RTL_LANGS } from "@/lib/spec/schema";
import "../../globals.css";

// Generated apps have their own root layout, so each page declares the app's own language and
// reading direction on <html> (WCAG 3.1.1), not Ultra's.

export const viewport: Viewport = { colorScheme: "light dark" };

// slug is a root parameter, so the build needs one known value to prerender the shell. Every
// other app renders on request (dynamicParams stays on). M5 keeps this to one sample slug.
export function generateStaticParams() {
  return [{ slug: "demo" }];
}

async function Html({ params, children }: LayoutProps<"/sites/[slug]">) {
  const site = await lookupSite((await params).slug);
  const lang = site?.spec.brand.lang ?? "en";
  return (
    <html lang={lang} dir={RTL_LANGS.has(lang) ? "rtl" : "ltr"} className="h-full">
      <head>
        <link rel="preload" href="/fonts/figtree-latin-var.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

export default function SiteRootLayout(props: LayoutProps<"/sites/[slug]">) {
  return (
    <Suspense>
      <Html {...props} />
    </Suspense>
  );
}
