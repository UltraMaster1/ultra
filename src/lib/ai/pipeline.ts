import { z } from "zod";
import { AppSpec, Brand, ContentRef, Plan, Section, SCHEMA_VERSION } from "@/lib/spec/schema";
import { AI } from "@/config/ai";
import { complete, type Model, type ModelUsage } from "./model";
import { BUILD_SYSTEM, CLARIFY_SYSTEM, EDIT_SYSTEM, REPAIR_SYSTEM, founderBlock } from "./prompts";

// Clarify → build → edit. Model output is untrusted data: every piece is parsed, validated against
// the strict schema, repaired once by the model if invalid, and otherwise replaced by a safe
// default the founder is told about. Nothing the model writes is ever executed or rendered as HTML.

export type Usage = ModelUsage;
const addUsage = (a: Usage, b: Usage): Usage => ({ inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens });
const ZERO: Usage = { inputTokens: 0, outputTokens: 0 };

/** The first JSON object in a model reply, ignoring code fences or stray prose around it. */
export function extractJson(text: string): unknown {
  const t = text.replace(/```(?:json)?/gi, "");
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object in reply");
  return JSON.parse(t.slice(start, end + 1));
}

// ---------- Clarify ----------

export const Questions = z.object({
  questions: z.array(z.object({ q: z.string().trim().min(3).max(90), options: z.array(z.string().trim().min(1).max(40)).min(2).max(4) }).strict()).max(3),
});
export type Questions = z.infer<typeof Questions>["questions"];

export async function clarify(model: Model, idea: string, signal?: AbortSignal): Promise<{ questions: Questions; usage: Usage }> {
  const { text, usage } = await complete(model, { model: AI.models.fast, system: CLARIFY_SYSTEM, prompt: founderBlock(idea), maxTokens: AI.maxTokens.clarify }, signal);
  try {
    return { questions: Questions.parse(extractJson(text)).questions, usage };
  } catch {
    return { questions: [], usage }; // questions are optional: a bad reply just skips this step
  }
}

// ---------- Build ----------

type PieceKind = "brand" | "section" | "plans" | "content";
const PIECE: Record<PieceKind, z.ZodType> = {
  brand: Brand,
  section: Section,
  plans: z.array(Plan).min(1).max(4),
  content: z.array(ContentRef).max(12),
};

export type BuildEvent =
  | { type: "progress"; step: PieceKind; label: string }
  | { type: "note"; text: string };

const SECTION_LABEL: Record<Section["type"], string> = { hero: "Intro", features: "Features", pricing: "Plans", faq: "Questions", cta: "Call to action", text: "Story" };

function pieceOf(obj: unknown): { kind: PieceKind; value: unknown } | null {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const keys = Object.keys(obj);
  if (keys.length !== 1) return null;
  const k = keys[0] as PieceKind;
  return k in PIECE ? { kind: k, value: (obj as Record<string, unknown>)[k] } : null;
}

async function repair(model: Model, kind: PieceKind, raw: string, error: string, signal?: AbortSignal) {
  const prompt = `Kind: ${kind}\nValidation error: ${error.slice(0, 600)}\nJSON:\n${raw.slice(0, 6000)}\n\nReturn the corrected value as {"${kind}": ...} on one line.`;
  const { text, usage } = await complete(model, { model: AI.models.fast, system: REPAIR_SYSTEM, prompt, maxTokens: AI.maxTokens.repair }, signal);
  try {
    const p = pieceOf(extractJson(text));
    if (p?.kind === kind) {
      const r = PIECE[kind].safeParse(p.value);
      if (r.success) return { value: r.data, usage };
    }
  } catch {
    /* fall through to the default */
  }
  return { value: null, usage };
}

const DEFAULT_BRAND: Brand = { name: "Untitled membership", tagline: "", tone: "friendly", palette: { accent: "#0a66ff", mode: "auto" }, typePairing: "modern", imageryStyle: "abstract" };
const DEFAULT_PLANS: z.infer<typeof Plan>[] = [
  { id: "monthly", name: "Monthly", price: { placeholder: true, hint: "Set your monthly price" }, currency: "usd", interval: "month", features: [] },
];
const DEFAULT_HERO = (name: string): Section => ({ type: "hero", headline: name, subhead: { placeholder: true, hint: "Say what members get, in one sentence" }, ctaLabel: "See plans" });

/** Puts validated pieces together into one spec that always passes the full schema. */
export function assemble(pieces: { brand?: Brand; sections: Section[]; plans?: z.infer<typeof Plan>[]; content?: z.infer<typeof ContentRef>[] }): { spec: AppSpec; notes: string[] } {
  const notes: string[] = [];
  const brand = pieces.brand ?? (notes.push("The name and colours need choosing: we used a neutral start."), DEFAULT_BRAND);
  // Exactly one hero, first; at most one pricing section; at most eight sections.
  const heroes = pieces.sections.filter((s) => s.type === "hero");
  const rest = pieces.sections.filter((s) => s.type !== "hero");
  const hero = heroes[0] ?? (notes.push("We added a simple intro to finish."), DEFAULT_HERO(brand.name));
  let seenPricing = false;
  const sections = [hero, ...rest.filter((s) => (s.type === "pricing" ? !seenPricing && (seenPricing = true) : true))].slice(0, 8);

  let plans = pieces.plans ?? (notes.push("Plans need setting up: we added one monthly plan for you to price."), DEFAULT_PLANS);
  const ids = new Set<string>();
  plans = plans.filter((p) => !ids.has(p.id) && ids.add(p.id));
  const contentIds = new Set<string>();
  const content = (pieces.content ?? [])
    .filter((c) => !contentIds.has(c.id) && contentIds.add(c.id))
    .map((c) => ({ ...c, requiredPlanIds: c.requiredPlanIds.filter((id) => ids.has(id)) }));

  const spec = AppSpec.parse({ schemaVersion: SCHEMA_VERSION, brand, sections, plans, content });
  return { spec, notes };
}

export async function build(
  model: Model,
  input: { idea: string; answers: { q: string; a: string }[] },
  onEvent: (e: BuildEvent) => void,
  signal?: AbortSignal,
): Promise<{ spec: AppSpec; notes: string[]; usage: Usage }> {
  const answers = input.answers.map((x) => `Q: ${x.q}\nA: ${x.a}`).join("\n");
  const prompt = `${founderBlock(input.idea + (answers ? `\n\n${answers}` : ""))}\n\nDesign this membership website.`;
  const stream = model.stream({ model: AI.models.build, system: BUILD_SYSTEM, prompt, maxTokens: AI.maxTokens.build }, signal);

  const got: { brand?: Brand; sections: Section[]; plans?: z.infer<typeof Plan>[]; content?: z.infer<typeof ContentRef>[] } = { sections: [] };
  const failed: { kind: PieceKind; raw: string; error: string }[] = [];
  let usage = ZERO;
  let buf = "";

  const accept = (kind: PieceKind, value: unknown) => {
    if (kind === "brand") got.brand = value as Brand;
    else if (kind === "section") got.sections.push(value as Section);
    else if (kind === "plans") got.plans = value as z.infer<typeof Plan>[];
    else got.content = value as z.infer<typeof ContentRef>[];
    const label = kind === "section" ? SECTION_LABEL[(value as Section).type] : kind === "brand" ? `Name and look: ${(value as Brand).name}` : kind === "plans" ? "Plans" : "Members’ library";
    onEvent({ type: "progress", step: kind, label });
  };
  const handleLine = (line: string) => {
    const raw = line.trim().replace(/^```(?:json)?|```$/g, "").trim();
    if (!raw) return;
    let obj: unknown;
    try {
      obj = JSON.parse(raw);
    } catch {
      return; // stray prose: ignore
    }
    const p = pieceOf(obj);
    if (!p) return;
    const r = PIECE[p.kind].safeParse(p.value);
    if (r.success) accept(p.kind, r.data);
    else failed.push({ kind: p.kind, raw, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  };

  for (;;) {
    const r = await stream.next();
    if (r.done) {
      usage = addUsage(usage, r.value);
      break;
    }
    buf += r.value;
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      handleLine(buf.slice(0, nl));
      buf = buf.slice(nl + 1);
    }
  }
  handleLine(buf);

  // One repair attempt per failed piece (at most four), then defaults.
  for (const f of failed.slice(0, 4)) {
    const fixed = await repair(model, f.kind, f.raw, f.error, signal);
    usage = addUsage(usage, fixed.usage);
    if (fixed.value !== null) accept(f.kind, fixed.value);
    else if (f.kind === "section") onEvent({ type: "note", text: "One section didn’t come out right, so we left it out." });
  }

  const { spec, notes } = assemble(got);
  for (const n of notes) onEvent({ type: "note", text: n });
  return { spec, notes, usage };
}

// ---------- Edit ----------

const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("set_brand"), brand: Brand }).strict(),
  z.object({ op: z.literal("replace_section"), index: z.number().int().min(0).max(7), section: Section }).strict(),
  z.object({ op: z.literal("insert_section"), index: z.number().int().min(0).max(8), section: Section }).strict(),
  z.object({ op: z.literal("remove_section"), index: z.number().int().min(0).max(7) }).strict(),
  z.object({ op: z.literal("move_section"), from: z.number().int().min(0).max(7), to: z.number().int().min(0).max(7) }).strict(),
  z.object({ op: z.literal("set_plans"), plans: z.array(Plan).min(1).max(4) }).strict(),
  z.object({ op: z.literal("set_content"), content: z.array(ContentRef).max(50) }).strict(),
]);
export const EditReply = z.object({ reply: z.string().trim().min(1).max(300), ops: z.array(Op).max(12) }).strict();
export type EditOp = z.infer<typeof Op>;

/** Applies edit ops to a copy of the spec. Returns null if an op points nowhere. */
export function applyOps(spec: AppSpec, ops: EditOp[]): unknown {
  const next = structuredClone(spec) as AppSpec;
  for (const op of ops) {
    const s = next.sections;
    switch (op.op) {
      case "set_brand":
        next.brand = op.brand;
        break;
      case "replace_section":
        if (op.index >= s.length) return null;
        s[op.index] = op.section;
        break;
      case "insert_section":
        if (op.index > s.length) return null;
        s.splice(op.index, 0, op.section);
        break;
      case "remove_section":
        if (op.index >= s.length) return null;
        s.splice(op.index, 1);
        break;
      case "move_section": {
        if (op.from >= s.length || op.to >= s.length) return null;
        const [moved] = s.splice(op.from, 1);
        s.splice(op.to, 0, moved!);
        break;
      }
      case "set_plans":
        next.plans = op.plans;
        break;
      case "set_content":
        next.content = op.content;
        break;
    }
  }
  return next;
}

export type EditResult = { ok: true; spec: AppSpec; reply: string; usage: Usage } | { ok: false; reply: string; usage: Usage };

export async function edit(model: Model, spec: AppSpec, instruction: string, signal?: AbortSignal): Promise<EditResult> {
  let usage = ZERO;
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = `Current app:\n${JSON.stringify(spec)}\n\n${founderBlock(instruction)}${lastError ? `\n\nYour previous answer was rejected: ${lastError.slice(0, 600)}. Try again.` : ""}`;
    const r = await complete(model, { model: AI.models.fast, system: EDIT_SYSTEM, prompt, maxTokens: AI.maxTokens.edit }, signal);
    usage = addUsage(usage, r.usage);
    try {
      const reply = EditReply.parse(extractJson(r.text));
      if (reply.ops.length === 0) return { ok: false, reply: reply.reply, usage };
      const next = applyOps(spec, reply.ops);
      const valid = AppSpec.safeParse(next);
      if (next && valid.success) return { ok: true, spec: valid.data, reply: reply.reply, usage };
      lastError = valid.success ? "an op pointed at a section that doesn't exist" : valid.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    } catch (e) {
      lastError = e instanceof Error ? e.message : "unreadable answer";
    }
  }
  return { ok: false, reply: "That change didn’t work out, so nothing was changed. Try saying it another way.", usage };
}
