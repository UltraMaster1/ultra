import { z } from "zod";
import { build, type BuildEvent } from "@/lib/ai/pipeline";
import { Idea, admit, ipGate, json, modelOrNull, noStore, readJson, sameOriginJson } from "@/lib/ai/guard";
import { currentOrNewDraft } from "@/lib/drafts/session";
import { draftStore } from "@/lib/drafts/store";

const Body = z
  .object({
    idea: Idea,
    answers: z.array(z.object({ q: z.string().trim().min(1).max(90), a: z.string().trim().min(1).max(40) }).strict()).max(3).default([]),
  })
  .strict();

export const maxDuration = 120;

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

  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: BuildEvent | { type: "done" } | { type: "error"; error: string }) => controller.enqueue(enc.encode(`${JSON.stringify(e)}\n`));
      try {
        const { spec } = await build(model, body.data, send, req.signal);
        await draftStore().saveSpec(draft.id, spec);
        send({ type: "done" });
      } catch {
        await draftStore().refundCall(draft.id);
        send({ type: "error", error: "The build stopped before it finished. Nothing was charged. Try again." });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { ...noStore, "content-type": "application/x-ndjson; charset=utf-8" } });
}
