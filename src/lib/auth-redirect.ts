import { createHash } from "node:crypto";
import { isAllowedRedirect } from "@/lib/webhook-signature";

/**
 * Where an auth email may send someone back to. The root domain is always fine. An app subdomain
 * is fine only if that app really exists and is published (`isPublished` checks the database),
 * so an email can never land on an unregistered or unpublished address. Anything else falls back
 * to the dashboard.
 */
export async function resolveAuthRedirect(
  redirectTo: string,
  domains: { rootDomain: string; appsDomain: string },
  isPublished: (slug: string) => Promise<boolean>,
): Promise<string> {
  const fallback = `https://${domains.rootDomain}/app`;
  if (!isAllowedRedirect(redirectTo, domains.rootDomain, domains.appsDomain)) return fallback;
  const host = new URL(redirectTo).hostname.toLowerCase();
  if (host === domains.rootDomain) return redirectTo;
  const slug = host.slice(0, -(domains.appsDomain.length + 1));
  return (await isPublished(slug)) ? redirectTo : fallback;
}

/** The Resend request for one email. The idempotency key makes retries and replays send once. */
export function resendRequest(
  email: { to: string; subject: string; text: string },
  deliveryId: string,
  cfg: { apiKey: string; from: string },
): RequestInit {
  return {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
      // Same delivery + same recipient + same content = one email. If the content changes between
      // retries (e.g. an app was unpublished), the key changes too, so Resend never rejects a retry.
      "Idempotency-Key": `${deliveryId}:${contentHash(email)}:${email.to}`.slice(0, 256),
    },
    body: JSON.stringify({ from: cfg.from, to: [email.to], subject: email.subject, text: email.text }),
  };
}

function contentHash(email: { to: string; subject: string; text: string }): string {
  return createHash("sha256").update(`${email.subject}\n${email.text}`).digest("hex").slice(0, 16);
}
