import "server-only";
import { z } from "zod";
import { AI } from "@/config/ai";
import { serverEnv } from "@/env";
import { draftStore, testMode } from "@/lib/drafts/store";
import { fakeModel } from "./fake";
import { anthropicModel, type Model } from "./model";

// Everything an AI request must pass before it may spend money, in one place.

export const noStore = { "cache-control": "no-store", "x-content-type-options": "nosniff" } as const;
export const json = (status: number, body: unknown) => Response.json(body, { status, headers: noStore });

export function modelOrNull(): Model | null {
  if (testMode()) return fakeModel();
  const key = serverEnv().ANTHROPIC_API_KEY;
  return key ? anthropicModel(key) : null;
}

/** Same-origin JSON only: blocks cross-site form posts and simple-request CSRF. */
export function sameOriginJson(req: Request): Response | null {
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return json(415, { error: "Send JSON." });
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return json(403, { error: "This request came from another site." });
  return null;
}

export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes: number): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  const text = await req.text();
  if (text.length > maxBytes) return { ok: false, res: json(413, { error: "That’s too long. Try something shorter." }) };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, res: json(400, { error: "That request wasn’t readable." }) };
  }
  const r = schema.safeParse(raw);
  return r.success ? { ok: true, data: r.data } : { ok: false, res: json(400, { error: "Some details were missing or too long." }) };
}

export function clientIp(req: Request): string {
  return (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "unknown").trim().slice(0, 64);
}

/** Per-IP bucket: checked before anything is created or spent. */
export async function ipGate(req: Request): Promise<Response | null> {
  const ok = await draftStore().rateLimit(`ai:ip:${clientIp(req)}`, AI.anon.perIp.capacity, AI.anon.perIp.perHour / 3600);
  return ok ? null : json(429, { error: "Lots of requests from your network. Wait a few minutes and try again." });
}

/** The global daily kill switch, then one call from the draft's allowance. */
export async function admit(draftId: string): Promise<Response | null> {
  const store = draftStore();
  const cap = serverEnv().ANON_AI_DAILY_TOKEN_CAP ?? AI.anon.dailyTokenCap;
  const dailyOk = cap > 0 && (await store.rateLimit("ai:anon:daily-tokens", cap, cap / 86_400, AI.maxTokens.build + 2_000));
  if (!dailyOk) return json(503, { error: "The builder is very busy right now. Please try again later today." });
  const callOk = await store.takeCall(draftId, AI.anon.callsPerDraft);
  if (!callOk) return json(429, { error: "You’ve used the free edits for this draft.", limit: true });
  return null;
}

export const Idea = z.string().trim().min(3).max(AI.maxPromptChars);
