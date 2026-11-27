import { z } from "zod";

// The App Spec: the only thing the AI writes. Every field is bounded, every object is strict,
// there is no free-form HTML/CSS/JS anywhere, and anything the founder must supply themselves
// (prices, facts about their business) can be a Placeholder that blocks publishing.

export const SCHEMA_VERSION = 1 as const;

const text = (max: number, min = 1) => z.string().trim().min(min).max(max);

export const Placeholder = z.object({ placeholder: z.literal(true), hint: text(80) }).strict();
export type Placeholder = z.infer<typeof Placeholder>;

/** A value the founder must confirm before publish. The AI uses a Placeholder instead of inventing it. */
const fillable = <T extends z.ZodType>(t: T) => z.union([t, Placeholder]);

const hex = z.string().regex(/^#[0-9a-f]{6}$/i, "a 6-digit hex colour");
const slugId = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/);

/** Constrained markdown: paragraphs, - lists, **bold**, *italic*, [text](https://…). Rendered without HTML. */
export const RichText = text(4000);

const Hero = z.object({ type: z.literal("hero"), headline: text(90), subhead: fillable(text(200)), ctaLabel: text(24) }).strict();
const Features = z
  .object({
    type: z.literal("features"),
    title: text(60),
    items: z.array(z.object({ title: text(48), body: fillable(text(160)) }).strict()).min(1).max(6),
  })
  .strict();
const Pricing = z.object({ type: z.literal("pricing"), title: text(60) }).strict();
const Faq = z
  .object({
    type: z.literal("faq"),
    title: text(60),
    items: z.array(z.object({ q: text(120), a: fillable(text(500)) }).strict()).min(1).max(8),
  })
  .strict();
const Cta = z.object({ type: z.literal("cta"), headline: text(90), ctaLabel: text(24) }).strict();
const TextSection = z.object({ type: z.literal("text"), title: text(60).optional(), body: RichText }).strict();

// No testimonial, review, logo-wall or statistics section types exist: the AI cannot produce them.
export const Section = z.discriminatedUnion("type", [Hero, Features, Pricing, Faq, Cta, TextSection]);
export type Section = z.infer<typeof Section>;

export const Price = fillable(z.object({ amountCents: z.number().int().min(100).max(10_000_000) }).strict());

export const Plan = z
  .object({
    id: slugId,
    name: text(30),
    price: Price,
    currency: z.literal("usd"),
    interval: z.enum(["month", "year", "one_time"]),
    features: z.array(text(80)).max(8),
  })
  .strict();
export type Plan = z.infer<typeof Plan>;

const VideoRef = z.object({ provider: z.enum(["youtube", "vimeo"]), id: z.string().regex(/^[A-Za-z0-9_-]{6,20}$/) }).strict();

export const ContentRef = z
  .object({
    id: slugId,
    title: text(80),
    summary: text(200).optional(),
    kind: z.enum(["post", "download", "link", "video"]),
    video: VideoRef.optional(),
    requiredPlanIds: z.array(slugId).max(4),
  })
  .strict();
export type ContentRef = z.infer<typeof ContentRef>;

export const TYPE_PAIRINGS = ["modern", "editorial", "friendly", "technical"] as const;

/** The app's language (BCP-47), so the page declares it and reads in the right direction. */
export const LANGS = ["en", "es", "fr", "de", "it", "pt", "nl", "pl", "tr", "sv", "ar", "he", "fa", "ur", "hi", "ja", "ko", "zh"] as const;
export const RTL_LANGS: ReadonlySet<string> = new Set(["ar", "he", "fa", "ur"]);

export const Brand = z
  .object({
    name: text(60),
    tagline: text(120, 0),
    lang: z.enum(LANGS).optional(),
    tone: z.enum(["friendly", "premium", "bold", "calm", "playful"]),
    palette: z.object({ accent: hex, mode: z.enum(["light", "dark", "auto"]) }).strict(),
    typePairing: z.enum(TYPE_PAIRINGS),
    imageryStyle: z.enum(["abstract", "none"]),
  })
  .strict();
export type Brand = z.infer<typeof Brand>;

export const AppSpec = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    brand: Brand,
    sections: z.array(Section).min(1).max(8),
    plans: z.array(Plan).min(1).max(4),
    content: z.array(ContentRef).max(50),
  })
  .strict()
  .superRefine((spec, ctx) => {
    const planIds = new Set(spec.plans.map((p) => p.id));
    if (planIds.size !== spec.plans.length) ctx.addIssue({ code: "custom", path: ["plans"], message: "plan ids must be unique" });
    const contentIds = new Set(spec.content.map((c) => c.id));
    if (contentIds.size !== spec.content.length) ctx.addIssue({ code: "custom", path: ["content"], message: "content ids must be unique" });
    spec.content.forEach((c, i) => {
      c.requiredPlanIds.forEach((id, j) => {
        if (!planIds.has(id)) ctx.addIssue({ code: "custom", path: ["content", i, "requiredPlanIds", j], message: `unknown plan "${id}"` });
      });
      if ((c.kind === "video") !== (c.video !== undefined)) {
        ctx.addIssue({ code: "custom", path: ["content", i, "video"], message: "video content needs a video, and only video content has one" });
      }
    });
    // Exactly one hero, first: every app then has one h1, at the top, in the right heading order.
    if (spec.sections[0]?.type !== "hero" || spec.sections.filter((s) => s.type === "hero").length !== 1) {
      ctx.addIssue({ code: "custom", path: ["sections"], message: "the first section must be the only hero" });
    }
    if (spec.sections.filter((s) => s.type === "pricing").length > 1) {
      ctx.addIssue({ code: "custom", path: ["sections"], message: "at most one pricing section" });
    }
  });
export type AppSpec = z.infer<typeof AppSpec>;

export function isPlaceholder(v: unknown): v is Placeholder {
  return typeof v === "object" && v !== null && (v as { placeholder?: unknown }).placeholder === true;
}

/** Every path in the spec still holding a Placeholder. Publishing is blocked while this is non-empty. */
export function findPlaceholders(value: unknown, path: (string | number)[] = []): { path: (string | number)[]; hint: string }[] {
  if (isPlaceholder(value)) return [{ path, hint: value.hint }];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPlaceholders(v, [...path, i]));
  if (typeof value === "object" && value !== null) {
    return Object.entries(value).flatMap(([k, v]) => findPlaceholders(v, [...path, k]));
  }
  return [];
}
