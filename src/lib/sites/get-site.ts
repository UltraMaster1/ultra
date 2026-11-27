import "server-only";
import { AppSpec, findPlaceholders } from "@/lib/spec/schema";
import { SAMPLE_GATED_BODIES } from "@/lib/spec/sample";
import { lookupSite } from "@/lib/sites/registry";

// Where the template gets an app. M2 serves the built-in samples; M5 reads published versions
// from the database through the same function, so pages never change.

export type Site = { slug: string; status: "draft" | "published"; spec: AppSpec };

/** Public hosts only ever see published apps; the preview host may see drafts. */
export async function getSite(slug: string, opts: { preview: boolean }): Promise<Site | null> {
  const site = await lookupSite(slug);
  if (!site) return null;
  if (site.status !== "published" && !opts.preview) return null;
  // Validate on read too: the renderer never trusts stored data.
  const parsed = AppSpec.safeParse(site.spec);
  if (!parsed.success) return null;
  // A live app can never show a placeholder: if one slipped through, refuse to serve it.
  if (site.status === "published" && findPlaceholders(parsed.data).length > 0) return null;
  return { ...site, spec: parsed.data };
}

/** Content bodies are scoped to their own app: one app's "welcome" is never another's. */
export async function getGatedBody(slug: string, contentId: string): Promise<string | null> {
  if (!(await lookupSite(slug))) return null;
  return SAMPLE_GATED_BODIES[slug]?.[contentId] ?? null;
}
