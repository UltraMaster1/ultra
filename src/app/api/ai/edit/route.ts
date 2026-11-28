import { z } from "zod";
import { AI } from "@/config/ai";
import { edit } from "@/lib/ai/pipeline";
import { admit, ipGate, json, modelOrNull, readJson, sameOriginJson } from "@/lib/ai/guard";
import { currentDraft } from "@/lib/drafts/session";
import { draftStore } from "@/lib/drafts/store";

const Body = z.object({ instruction: z.string().trim().min(2).max(AI.maxPromptChars) }).strict();

export async function POST(req: Request) {
  const bad = sameOriginJson(req);
  if (bad) return bad;
  const body = await readJson(req, Body, 8_000);
  if (!body.ok) return body.res;
  const draft = await currentDraft();
  if (!draft?.spec) return json(404, { error: "There’s no app to change yet. Start by describing one." });
  const model = modelOrNull();
  if (!model) return json(503, { error: "The builder is paused for a moment. Please try again soon." });
  const busy = await ipGate(req);
  if (busy) return busy;
  const denied = await admit(draft.id);
  if (denied) return denied;
  try {
    const r = await edit(model, draft.spec, body.data.instruction, req.signal);
    if (r.ok) await draftStore().saveSpec(draft.id, r.spec);
    else await draftStore().refundCall(draft.id); // nothing changed, nothing charged
    return json(200, { ok: r.ok, reply: r.reply });
  } catch {
    await draftStore().refundCall(draft.id);
    return json(502, { error: "That change didn’t go through. Nothing was charged. Try again." });
  }
}
