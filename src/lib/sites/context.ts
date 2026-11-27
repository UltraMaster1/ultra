import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getSite, type Site } from "@/lib/sites/get-site";
import { viewerFromPreviewParam, type Viewer } from "@/components/site/viewer";
import { previewQuery, type Nav } from "@/components/site/nav";
import { derivePalette } from "@/lib/spec/theme";

export type SiteContext = { site: Site; preview: boolean; nav: Nav; viewer: Viewer };

/**
 * Resolves the app for this request. The preview flag comes only from proxy.ts (which strips any
 * client-sent copy). Only the preview may pick a viewer state; real visitors are always visitors
 * until sign-in exists.
 */
export async function siteContext(slug: string, as?: string | string[]): Promise<SiteContext> {
  const h = await headers();
  const preview = h.get("x-ultra-preview") === "1";
  const site = await getSite(slug, { preview });
  if (!site) notFound();
  const planIds = site.spec.plans.map((p) => p.id);
  const viewer = preview && typeof as === "string" ? viewerFromPreviewParam(as, planIds) : { kind: "visitor" as const };
  // Set only by proxy.ts (client copies are stripped): "/<signed token>" in the preview, else "".
  const base = preview ? (h.get("x-ultra-base") ?? "").replace(/[^A-Za-z0-9_./-]/g, "") : "";
  return { site, preview, nav: { base, query: previewQuery(preview, as) }, viewer };
}

export function siteMetadata(ctx: SiteContext, title?: string) {
  const name = ctx.site.spec.brand.name;
  return {
    title: { absolute: title ? `${title} · ${name}` : name },
    description: ctx.site.spec.brand.tagline || undefined,
    robots: ctx.preview || ctx.site.status !== "published" ? { index: false, follow: false } : undefined,
    icons: [{ url: appIcon(ctx.site.spec.brand.name, ctx.site.spec.brand.palette.accent), type: "image/svg+xml" }],
  };
}

const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };

/** Each app's own tab icon: its first letter on its (contrast-checked) accent, as an inline SVG. */
export function appIcon(name: string, accentHex: string): string {
  const letter = (Array.from(name.trim())[0] ?? "•").toUpperCase().replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c);
  const p = derivePalette(/^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex : "#1d1d1f", "light");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${p.accent}"/><text x="32" y="44" text-anchor="middle" font-family="system-ui,sans-serif" font-size="36" font-weight="700" fill="${p.accentForeground}">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
