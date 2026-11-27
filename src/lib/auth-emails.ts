import { isAllowedRedirect } from "@/lib/webhook-signature";

// Pure builder for auth emails, so the rules are unit-tested without a network.

export type AuthEmailPayload = {
  user: { email: string; new_email?: string | undefined };
  email_data: {
    token: string;
    token_hash: string;
    token_hash_new?: string | undefined;
    redirect_to: string;
    email_action_type: "signup" | "magiclink" | "recovery" | "invite" | "email_change" | "reauthentication";
  };
};

export type AuthEmail = { to: string; subject: string; text: string };

type Ctx = { supabaseUrl: string; rootDomain: string; appsDomain: string; brandName: string };

const SUBJECT: Record<AuthEmailPayload["email_data"]["email_action_type"], string> = {
  signup: "Confirm your email for {b}",
  magiclink: "Your {b} sign-in link",
  recovery: "Reset your {b} password",
  invite: "You're invited to {b}",
  email_change: "Confirm your new email for {b}",
  reauthentication: "Confirm it's you on {b}",
};

export function buildAuthEmails(p: AuthEmailPayload, ctx: Ctx): AuthEmail[] {
  const { email_action_type: type, token, token_hash, token_hash_new, redirect_to } = p.email_data;
  const redirect = isAllowedRedirect(redirect_to, ctx.rootDomain, ctx.appsDomain)
    ? redirect_to
    : `https://${ctx.rootDomain}/app`;
  const subject = SUBJECT[type].replace("{b}", ctx.brandName);

  const link = (hash: string) => {
    const u = new URL(`${ctx.supabaseUrl}/auth/v1/verify`);
    u.searchParams.set("token", hash);
    u.searchParams.set("type", type);
    u.searchParams.set("redirect_to", redirect);
    return u.toString();
  };
  const text = (url: string) =>
    `${subject}\n\nOpen this link to continue:\n${url}\n\nIf you didn't ask for this, you can ignore this email.`;

  // Reauthentication confirms a sensitive action with a one-time code, not a link.
  if (type === "reauthentication") {
    return [{ to: p.user.email, subject, text: `${subject}\n\nYour code: ${token}\n\nIt expires soon. If you didn't ask for this, change your password.` }];
  }

  // Secure email change: Supabase sends two hashes. Per its Send Email Hook docs, the hash named
  // `token_hash_new` goes to the CURRENT address and `token_hash` goes to the NEW address.
  if (type === "email_change" && p.user.new_email) {
    const out: AuthEmail[] = [{ to: p.user.new_email, subject, text: text(link(token_hash)) }];
    if (token_hash_new) out.push({ to: p.user.email, subject, text: text(link(token_hash_new)) });
    return out;
  }
  return [{ to: p.user.email, subject, text: text(link(token_hash)) }];
}
