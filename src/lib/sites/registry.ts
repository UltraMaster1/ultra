import { SAMPLE_DRAFT_SPEC, SAMPLE_SPEC } from "@/lib/spec/sample";
import type { AppSpec } from "@/lib/spec/schema";

// The list of apps the template can serve. M2: the built-in samples. M5 replaces this module's
// lookup with a cached database read, keeping the same signature for proxy.ts and the pages.

export type SiteRecord = { slug: string; status: "draft" | "published"; spec: AppSpec };

const SITES: Record<string, SiteRecord> = {
  demo: { slug: "demo", status: "published", spec: SAMPLE_SPEC },
  "demo-draft": { slug: "demo-draft", status: "draft", spec: SAMPLE_DRAFT_SPEC },
};

export async function lookupSite(slug: string): Promise<SiteRecord | null> {
  return SITES[slug] ?? null;
}

/**
 * Whether a path inside an app exists, decided before anything renders so a missing page is a
 * real 404 (streamed pages can't change their status once they start).
 */
export function pathExists(spec: AppSpec, path: string): boolean {
  const parts = path.split("/").filter(Boolean);
  if (parts.length === 0) return true;
  if (parts[0] === "members") {
    if (parts.length === 1) return true;
    return parts.length === 2 && spec.content.some((c) => c.id === parts[1]);
  }
  if (parts[0] === "join") return parts.length === 2 && spec.plans.some((p) => p.id === parts[1]);
  return false;
}
