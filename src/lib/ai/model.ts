import "server-only";
import Anthropic from "@anthropic-ai/sdk";

// The one seam between Ultra and a language model. Everything above this file sees text in and
// text out, so tests swap in a deterministic fake (ULTRA_TEST_MODE=1) and never call the network.

export type ModelRequest = { model: string; system: string; prompt: string; maxTokens: number };
export type ModelUsage = { inputTokens: number; outputTokens: number };
export type ModelStream = AsyncGenerator<string, ModelUsage, void>;

export interface Model {
  stream(req: ModelRequest, signal?: AbortSignal): ModelStream;
}

export class ModelUnavailable extends Error {}

export function anthropicModel(apiKey: string): Model {
  const client = new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
  return {
    async *stream(req, signal) {
      const s = client.messages.stream(
        {
          model: req.model,
          max_tokens: req.maxTokens,
          // The system prompt (rules, schema, examples) is identical across calls: cache it.
          system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content: req.prompt }],
        },
        { signal },
      );
      try {
        for await (const ev of s) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
        }
        const final = await s.finalMessage();
        const u = final.usage;
        return {
          inputTokens: u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
          outputTokens: u.output_tokens,
        };
      } catch (e) {
        if (signal?.aborted) throw e;
        throw new ModelUnavailable(e instanceof Error ? e.message : "model error");
      }
    },
  };
}

/** Collects a whole stream into one string, plus its usage. */
export async function complete(model: Model, req: ModelRequest, signal?: AbortSignal): Promise<{ text: string; usage: ModelUsage }> {
  const it = model.stream(req, signal);
  let text = "";
  for (;;) {
    const r = await it.next();
    if (r.done) return { text, usage: r.value };
    text += r.value;
  }
}
