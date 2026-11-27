import { z } from "zod";
import { serverEnv } from "@/env";
import { BRAND } from "@/config/brand";
import { isAllowedRedirect, verifyStandardWebhook } from "@/lib/webhook-signature";

// Supabase Auth "Send Email" hook: every auth email goes through Resend, not Supabase's
// rate-limited SMTP. Signature verified; redirect targets restricted to our own hosts.

const payload = z.object({
  user: z.object({ email: z.email() }),
  email_data: z.object({
    token_hash: z.string().min(1),
    redirect_to: z.string(),
    email_action_type: z.enum(["signup", "magiclink", "recovery", "invite", "email_change", "reauthentication"]),
  }),
});

const SUBJECTS: Record<z.infer<typeof payload>["email_data"]["email_action_type"], string> = {
  signup: `Confirm your email for ${BRAND.name}`,
  magiclink: `Your ${BRAND.name} sign-in link`,
  recovery: `Reset your ${BRAND.name} password`,
  invite: `You're invited to ${BRAND.name}`,
  email_change: `Confirm your new email for ${BRAND.name}`,
  reauthentication: `Confirm it's you on ${BRAND.name}`,
};

export async function POST(request: Request): Promise<Response> {
  const env = serverEnv();
  const body = await request.text();

  const ok = verifyStandardWebhook({
    secret: env.SEND_EMAIL_HOOK_SECRET,
    id: request.headers.get("webhook-id"),
    timestamp: request.headers.get("webhook-timestamp"),
    signatureHeader: request.headers.get("webhook-signature"),
    body,
  });
  if (!ok) return Response.json({ error: "invalid signature" }, { status: 401 });

  let data: z.infer<typeof payload>;
  try {
    data = payload.parse(JSON.parse(body));
  } catch {
    return Response.json({ error: "invalid payload" }, { status: 400 });
  }

  const { email_action_type: type, token_hash, redirect_to } = data.email_data;
  const redirect = isAllowedRedirect(redirect_to, env.ROOT_DOMAIN, env.APPS_DOMAIN)
    ? redirect_to
    : `https://${env.ROOT_DOMAIN}/app`;

  const link = new URL(`${env.SUPABASE_URL}/auth/v1/verify`);
  link.searchParams.set("token", token_hash);
  link.searchParams.set("type", type);
  link.searchParams.set("redirect_to", redirect);

  const subject = SUBJECTS[type];
  const text = `${subject}\n\nOpen this link to continue:\n${link.toString()}\n\nIf you didn't ask for this, you can ignore this email.`;

  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [data.user.email], subject, text }),
  });

  if (!sent.ok) {
    // Supabase surfaces a non-2xx to the user as "email could not be sent"; no details leak.
    return Response.json({ error: "email provider error" }, { status: 502 });
  }
  return Response.json({});
}
