import { z } from "zod";
import { serverEnv } from "@/env";
import { BRAND } from "@/config/brand";
import { adminClient } from "@/lib/supabase/admin";
import { buildAuthEmails } from "@/lib/auth-emails";
import { resendRequest, resolveAuthRedirect } from "@/lib/auth-redirect";
import { verifyStandardWebhook } from "@/lib/webhook-signature";

// Supabase Auth "Send Email" hook: every auth email goes through Resend, not Supabase's
// rate-limited SMTP. Signature verified; links only lead to our root domain or a published app;
// Resend's idempotency key (remembered 24 h) makes retries and replays send each email once.

const payload = z.object({
  user: z.object({ email: z.email(), new_email: z.email().optional() }),
  email_data: z.object({
    token: z.string().default(""),
    token_hash: z.string().min(1),
    token_hash_new: z.string().optional(),
    redirect_to: z.string(),
    email_action_type: z.enum(["signup", "magiclink", "recovery", "invite", "email_change", "reauthentication"]),
  }),
});

export async function POST(request: Request): Promise<Response> {
  const env = serverEnv();
  const body = await request.text();
  const webhookId = request.headers.get("webhook-id");

  const ok = verifyStandardWebhook({
    secret: env.SEND_EMAIL_HOOK_SECRET,
    id: webhookId,
    timestamp: request.headers.get("webhook-timestamp"),
    signatureHeader: request.headers.get("webhook-signature"),
    body,
  });
  if (!ok || !webhookId) return Response.json({ error: "invalid signature" }, { status: 401 });

  const parsed = payload.safeParse(safeJson(body));
  if (!parsed.success) return Response.json({ error: "invalid payload" }, { status: 400 });

  const db = adminClient();
  const redirect = await resolveAuthRedirect(
    parsed.data.email_data.redirect_to,
    { rootDomain: env.ROOT_DOMAIN, appsDomain: env.APPS_DOMAIN },
    async (slug) => {
      const { data } = await db.from("apps").select("id").eq("slug", slug).eq("status", "published").maybeSingle();
      return data !== null;
    },
  );

  const emails = buildAuthEmails(parsed.data, { supabaseUrl: env.SUPABASE_URL, brandName: BRAND.name, redirect });
  for (const email of emails) {
    const sent = await fetch("https://api.resend.com/emails", resendRequest(email, webhookId, { apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM }));
    // Non-2xx makes Supabase retry; the same idempotency key means nothing is sent twice.
    if (!sent.ok) return Response.json({ error: "email provider error" }, { status: 502 });
  }
  return Response.json({});
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
