import { SAMPLE_DRAFT_SPEC, SAMPLE_SPEC } from "@/lib/spec/sample";
import type { AppSpec } from "@/lib/spec/schema";
import { FIXTURES } from "@/lib/spec/fixtures";
import { AppSpec as AppSpecSchema, findPlaceholders } from "@/lib/spec/schema";
import { draftIdFromSlug, draftStore } from "@/lib/drafts/store";

// The list of apps the template can serve. M2: the built-in samples. M5 replaces this module's
// lookup with a cached database read, keeping the same signature for proxy.ts and the pages.

export type SiteRecord = { slug: string; status: "draft" | "published"; spec: AppSpec };

const SITES: Record<string, SiteRecord> = {
  demo: { slug: "demo", status: "published", spec: SAMPLE_SPEC },
  "demo-draft": { slug: "demo-draft", status: "draft", spec: SAMPLE_DRAFT_SPEC },
};

// Edge-case fixtures for the test gates only. env.ts refuses ULTRA_FIXTURES in production deploys.
const fixturesOn = () => process.env.ULTRA_FIXTURES === "1";

/**
 * The app for a slug, or null. Drafts ("draft-<id>") are always status "draft", so only the signed
 * preview can show them. Every record is re-validated here, and a "published" spec that still has
 * placeholders is refused, so the proxy decides every 404 before a page starts streaming.
 */
export async function lookupSite(slug: string): Promise<SiteRecord | null> {
  let rec: SiteRecord | null = null;
  const draftId = draftIdFromSlug(slug);
  if (draftId) {
    const d = await draftStore().byId(draftId);
    rec = d?.spec ? { slug, status: "draft", spec: d.spec } : null;
  } else if (Object.hasOwn(SITES, slug)) rec = SITES[slug] ?? null;
  else if (fixturesOn() && Object.hasOwn(FIXTURES, slug)) rec = { slug, status: "published", spec: FIXTURES[slug]! };
  if (!rec || !AppSpecSchema.safeParse(rec.spec).success) return null;
  if (rec.status === "published" && findPlaceholders(rec.spec).length > 0) return null;
  return rec;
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
