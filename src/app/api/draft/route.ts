import { z } from "zod";
import { AI } from "@/config/ai";
import { serverEnv } from "@/env";
import { json, readJson, sameOriginJson } from "@/lib/ai/guard";
import { detectClaims } from "@/lib/spec/claims";
import { AppSpec, findPlaceholders } from "@/lib/spec/schema";
import { currentDraft } from "@/lib/drafts/session";
import { draftSlug, draftStore } from "@/lib/drafts/store";
import { mintPreviewToken } from "@/lib/sites/preview-token";

// The visitor's own draft: read it (with a fresh signed preview link) or replace it with a spec
// they edited by hand or restored with Undo. Every write is validated against the strict schema.

function previewOrigin(req: Request): string {
  const host = req.headers.get("host") ?? "";
  const local = /^localhost(:\d+)?$/.exec(host);
  const allowLocal = process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCALHOST_APPS === "1";
  return local && allowLocal ? `http://preview.localhost${local[1] ?? ""}` : `https://preview.${serverEnv().APPS_DOMAIN}`;
}

export async function GET(req: Request) {
  const draft = await currentDraft();
  if (!draft) return json(404, { error: "No draft yet." });
  const token = draft.spec ? await mintPreviewToken(draftSlug(draft.id), serverEnv().PREVIEW_SIGNING_SECRET, 2 * 60 * 60) : null;
  return json(200, {
    spec: draft.spec,
    previewUrl: token ? `${previewOrigin(req)}/${token}/` : null,
    placeholders: draft.spec ? findPlaceholders(draft.spec).length : 0,
    claims: draft.spec ? detectClaims(draft.spec) : [],
    callsLeft: Math.max(0, AI.anon.callsPerDraft - draft.aiCalls),
  });
}

const Body = z.object({ spec: AppSpec }).strict();

export async function PUT(req: Request) {
  const bad = sameOriginJson(req);
  if (bad) return bad;
  const body = await readJson(req, Body, 300_000);
  if (!body.ok) return body.res;
  const draft = await currentDraft();
  if (!draft) return json(404, { error: "No draft yet." });
  await draftStore().saveSpec(draft.id, body.data.spec);
  return json(200, { ok: true });
}
