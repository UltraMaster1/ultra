import { z } from "zod";
import { serverEnv } from "@/env";
import { BRAND } from "@/config/brand";
import { adminClient } from "@/lib/supabase/admin";
import { buildAuthEmails } from "@/lib/auth-emails";
import { verifyStandardWebhook } from "@/lib/webhook-signature";

// Supabase Auth "Send Email" hook: every auth email goes through Resend, not Supabase's
// rate-limited SMTP. Signature verified, each delivery sent once, redirects limited to our hosts.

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

  // Send each delivery once: a replayed or retried request inside the signature window is a no-op.
  const db = adminClient();
  const claim = await db.from("hook_deliveries").insert({ webhook_id: webhookId });
  if (claim.error) {
    if (claim.error.code === "23505") return Response.json({});
    return Response.json({ error: "storage error" }, { status: 500 });
  }

  const emails = buildAuthEmails(parsed.data, {
    supabaseUrl: env.SUPABASE_URL,
    rootDomain: env.ROOT_DOMAIN,
    appsDomain: env.APPS_DOMAIN,
    brandName: BRAND.name,
  });

  for (const email of emails) {
    const sent = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // Resend drops a repeat with the same key, so a retry after a timeout never sends twice.
        "Idempotency-Key": `${webhookId}:${email.to}`,
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [email.to], subject: email.subject, text: email.text }),
    });
    if (!sent.ok) {
      // Release the claim so Supabase's retry can send it; no provider details leak.
      await db.from("hook_deliveries").delete().eq("webhook_id", webhookId);
      return Response.json({ error: "email provider error" }, { status: 502 });
    }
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
