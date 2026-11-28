import { z } from "zod";
import { clarify } from "@/lib/ai/pipeline";
import { Idea, admit, ipGate, json, modelOrNull, readJson, sameOriginJson } from "@/lib/ai/guard";
import { currentOrNewDraft } from "@/lib/drafts/session";
import { draftStore } from "@/lib/drafts/store";

const Body = z.object({ idea: Idea }).strict();

export async function POST(req: Request) {
  const bad = sameOriginJson(req);
  if (bad) return bad;
  const body = await readJson(req, Body, 8_000);
  if (!body.ok) return body.res;
  const model = modelOrNull();
  if (!model) return json(503, { error: "The builder is paused for a moment. Please try again soon." });
  const busy = await ipGate(req);
  if (busy) return busy;
  const draft = await currentOrNewDraft();
  const denied = await admit(draft.id);
  if (denied) return denied;
  try {
    const { questions } = await clarify(model, body.data.idea, req.signal);
    return json(200, { questions });
  } catch {
    await draftStore().refundCall(draft.id);
    return json(200, { questions: [] }); // questions are optional: go straight to building
  }
}
