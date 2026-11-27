import "server-only";
import { z } from "zod";

// Server environment, validated once. Import only from server code ("server-only" enforces it).
// Values are never logged. Browser-safe values live in src/env.public.ts.
const domain = z
  .string()
  .transform((s) => s.trim().toLowerCase().replace(/\.$/, ""))
  .pipe(z.string().regex(/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/));

const DEV_DEFAULTS = { ROOT_DOMAIN: "getultra.com", APPS_DOMAIN: "ultraapps.com" } as const;

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  ROOT_DOMAIN: domain.optional(),
  APPS_DOMAIN: domain.optional(),
  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  SEND_EMAIL_HOOK_SECRET: z
    .string()
    .regex(/^v1,whsec_[A-Za-z0-9+/]+={0,2}$/)
    // Standard Webhooks secrets are 24–64 random bytes; anything under 24 is a typo, not a secret.
    .refine((v) => Buffer.from(v.slice("v1,whsec_".length), "base64").length >= 24, "secret must be at least 24 bytes"),
  RESEND_API_KEY: z.string().startsWith("re_"),
  // Signs private preview links (HMAC). At least 32 random characters; rotate to revoke all links.
  PREVIEW_SIGNING_SECRET: z.string().min(32),
  EMAIL_FROM: z.string().min(3).default("Ultra <hello@getultra.com>"),
  // The builder's model key. Optional so the site boots without it; AI routes say "paused" instead.
  ANTHROPIC_API_KEY: z.string().startsWith("sk-ant-").optional(),
  // Kill switch: the most tokens all anonymous drafts together may spend per day.
  ANON_AI_DAILY_TOKEN_CAP: z.coerce.number().int().min(0).optional(),
  ADMIN_USER_IDS: z
    .string()
    .default("")
    .transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean))
    .pipe(z.array(z.uuid())),
});

export type ServerEnv = Omit<z.infer<typeof schema>, "ROOT_DOMAIN" | "APPS_DOMAIN"> & {
  ROOT_DOMAIN: string;
  APPS_DOMAIN: string;
};

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing server environment variables: ${names}`);
  }
  const d = result.data;
  if (d.NODE_ENV === "production" && (!d.ROOT_DOMAIN || !d.APPS_DOMAIN)) {
    throw new Error("Invalid or missing server environment variables: ROOT_DOMAIN, APPS_DOMAIN (required in production)");
  }
  // Test-only switches must never reach a real deploy (Vercel sets VERCEL_ENV on every deploy).
  const testOnly = ["ULTRA_FIXTURES", "ALLOW_LOCALHOST_APPS", "ULTRA_TEST_MODE"].filter((k) => source[k] === "1");
  if (source.VERCEL_ENV && testOnly.length) {
    throw new Error(`Test-only switches are set on a deploy: ${testOnly.join(", ")}`);
  }
  return {
    ...d,
    ROOT_DOMAIN: d.ROOT_DOMAIN ?? DEV_DEFAULTS.ROOT_DOMAIN,
    APPS_DOMAIN: d.APPS_DOMAIN ?? DEV_DEFAULTS.APPS_DOMAIN,
  };
}

let cached: ServerEnv | undefined;
export function serverEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
