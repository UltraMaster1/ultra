import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { AppSpec } from "@/lib/spec/schema";

// Anonymous drafts: what someone builds before signing up. Service-role only (RLS denies everyone
// else); the browser holds a random secret in an HttpOnly cookie and we store only its hash.
// ULTRA_TEST_MODE=1 swaps in an in-memory store so browser tests never touch the live database.

export type Draft = { id: string; spec: AppSpec | null; aiCalls: number };

export interface DraftStore {
  create(cookieHash: string): Promise<Draft>;
  byCookie(cookieHash: string): Promise<Draft | null>;
  byId(id: string): Promise<Draft | null>;
  saveSpec(id: string, spec: AppSpec): Promise<void>;
  /** Atomically spends one AI call if the draft is under `max`. */
  takeCall(id: string, max: number): Promise<boolean>;
  refundCall(id: string): Promise<void>;
  /** Token bucket shared across requests (per IP, global kill switch). */
  rateLimit(key: string, capacity: number, refillPerSec: number, cost?: number): Promise<boolean>;
}

const parseSpec = (raw: unknown): AppSpec | null => {
  const r = AppSpec.safeParse(raw);
  return r.success ? r.data : null; // a stored spec that no longer validates is treated as empty
};

function supabaseStore(): DraftStore {
  const db = () => adminClient();
  const row = (r: { id: string; spec: unknown; ai_calls: number } | null): Draft | null => (r ? { id: r.id, spec: parseSpec(r.spec), aiCalls: r.ai_calls } : null);
  return {
    async create(cookieHash) {
      const { data, error } = await db().from("anon_drafts").insert({ cookie_hash: cookieHash }).select("id, spec, ai_calls").single();
      if (error || !data) throw new Error("could not create draft");
      return row(data)!;
    },
    async byCookie(cookieHash) {
      const { data } = await db().from("anon_drafts").select("id, spec, ai_calls").eq("cookie_hash", cookieHash).gt("expires_at", new Date().toISOString()).maybeSingle();
      return row(data);
    },
    async byId(id) {
      const { data } = await db().from("anon_drafts").select("id, spec, ai_calls").eq("id", id).gt("expires_at", new Date().toISOString()).maybeSingle();
      return row(data);
    },
    async saveSpec(id, spec) {
      const { data, error } = await db().from("anon_drafts").update({ spec }).eq("id", id).select("id");
      if (error || !data?.length) throw new Error("could not save draft");
    },
    async takeCall(id, max) {
      const { data, error } = await db().rpc("anon_draft_take_call", { p_id: id, p_max: max });
      return !error && data === true;
    },
    async refundCall(id) {
      await db().rpc("anon_draft_refund_call", { p_id: id });
    },
    async rateLimit(key, capacity, refillPerSec, cost = 1) {
      const { data, error } = await db().rpc("rate_limit_take", { p_key: key, p_capacity: capacity, p_refill_per_sec: refillPerSec, p_cost: cost });
      return !error && data === true; // fail closed
    },
  };
}

function memoryStore(): DraftStore {
  type Row = Draft & { cookieHash: string };
  const g = globalThis as unknown as { __ultraDrafts?: Map<string, Row>; __ultraBuckets?: Map<string, { tokens: number; at: number }> };
  const rows = (g.__ultraDrafts ??= new Map());
  const buckets = (g.__ultraBuckets ??= new Map());
  const copy = (r: Row | undefined): Draft | null => (r ? { id: r.id, spec: r.spec ? structuredClone(r.spec) : null, aiCalls: r.aiCalls } : null);
  return {
    async create(cookieHash) {
      const r: Row = { id: crypto.randomUUID(), spec: null, aiCalls: 0, cookieHash };
      rows.set(r.id, r);
      return copy(r)!;
    },
    async byCookie(h) {
      return copy([...rows.values()].find((r) => r.cookieHash === h));
    },
    async byId(id) {
      return copy(rows.get(id));
    },
    async saveSpec(id, spec) {
      const r = rows.get(id);
      if (!r) throw new Error("could not save draft");
      r.spec = structuredClone(spec);
    },
    async takeCall(id, max) {
      const r = rows.get(id);
      if (!r || r.aiCalls >= max) return false;
      r.aiCalls++;
      return true;
    },
    async refundCall(id) {
      const r = rows.get(id);
      if (r) r.aiCalls = Math.max(0, r.aiCalls - 1);
    },
    async rateLimit(key, capacity, refillPerSec, cost = 1) {
      const now = Date.now() / 1000;
      const b = buckets.get(key) ?? { tokens: capacity, at: now };
      const tokens = Math.min(capacity, b.tokens + (now - b.at) * refillPerSec);
      const ok = tokens >= cost;
      buckets.set(key, { tokens: ok ? tokens - cost : tokens, at: now });
      return ok;
    },
  };
}

export const testMode = () => process.env.ULTRA_TEST_MODE === "1";
export const draftStore = (): DraftStore => (testMode() ? memoryStore() : supabaseStore());

/** Preview slug for a draft. "draft-" is reserved from real app slugs in TS and SQL. */
export const draftSlug = (id: string) => `draft-${id.replace(/-/g, "")}`;
export function draftIdFromSlug(slug: string): string | null {
  const m = /^draft-([0-9a-f]{32})$/.exec(slug);
  if (!m) return null;
  const h = m[1]!;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
