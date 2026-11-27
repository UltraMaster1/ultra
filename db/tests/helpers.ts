import postgres from "postgres";
import { randomUUID } from "node:crypto";

export const sql = postgres(process.env.DATABASE_URL ?? "", { max: 1, onnotice: () => {} });

type Tx = postgres.TransactionSql;

/** Run `fn` as an authenticated user (or anon / service_role) inside a rolled-back transaction. */
export async function as<T>(who: string | "anon" | "service_role", fn: (tx: Tx) => Promise<T>): Promise<T> {
  let result: T | undefined;
  let error: unknown;
  await sql
    .begin(async (tx) => {
      if (who === "anon") {
        await tx`select set_config('role', 'anon', true)`;
      } else if (who === "service_role") {
        await tx`select set_config('role', 'service_role', true)`;
      } else {
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: who, role: "authenticated" })}, true)`;
        await tx`select set_config('role', 'authenticated', true)`;
      }
      try {
        result = await fn(tx);
      } catch (e) {
        error = e;
      }
      throw new Rollback();
    })
    .catch((e: unknown) => {
      if (!(e instanceof Rollback)) throw e;
    });
  if (error) throw error;
  return result as T;
}

class Rollback extends Error {}

/** Expect a statement to be refused by privileges, RLS or a constraint. */
export async function refused(who: string, fn: (tx: Tx) => Promise<unknown>): Promise<string> {
  try {
    await as(who, fn);
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error("Expected the statement to be refused, but it succeeded");
}

export type Seed = {
  userA: string;
  userB: string;
  member: string;
  wsA: string;
  wsB: string;
  appA: string;
  appB: string;
  versionA: string;
  planA: string;
};

/** Seeds two tenants with one app each, as the superuser (bypassing RLS), committed. */
export async function seed(): Promise<Seed> {
  const userA = randomUUID();
  const userB = randomUUID();
  const member = randomUUID();
  await sql`insert into auth.users (id, email) values
    (${userA}, ${`a-${userA}@x.test`}), (${userB}, ${`b-${userB}@x.test`}), (${member}, ${`m-${member}@x.test`})`;

  const [wa] = await sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userA })}, false), public.create_workspace('A') as id`;
  const [wb] = await sql`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userB })}, false), public.create_workspace('B') as id`;
  await sql`select set_config('request.jwt.claims', '', false)`;
  const wsA = wa!.id as string;
  const wsB = wb!.id as string;

  const slug = () => `t${randomUUID().slice(0, 8)}`;
  const [aa] = await sql`insert into public.apps (workspace_id, name, slug) values (${wsA}, 'App A', ${slug()}) returning id`;
  const [ab] = await sql`insert into public.apps (workspace_id, name, slug) values (${wsB}, 'App B', ${slug()}) returning id`;
  const appA = aa!.id as string;
  const appB = ab!.id as string;

  const [va] = await sql`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by)
    values (${appA}, ${wsA}, 1, ${sql.json({ brand: { name: "A" } })}, 1, 'ai') returning id`;
  await sql`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by)
    values (${appB}, ${wsB}, 1, ${sql.json({ brand: { name: "B" } })}, 1, 'ai')`;
  const [pa] = await sql`insert into public.app_plans (app_id, workspace_id, name, amount_cents, interval)
    values (${appA}, ${wsA}, 'Monthly', 1500, 'month') returning id`;

  for (const [ws, app] of [[wsA, appA], [wsB, appB]] as const) {
    await sql`insert into public.chat_messages (app_id, workspace_id, role, content) values (${app}, ${ws}, 'user', 'hi')`;
    await sql`insert into public.payments (app_id, workspace_id, stripe_object_id, stripe_account_id, amount_cents, fee_cents, fee_rate_bps, status)
      values (${app}, ${ws}, ${`pi_${randomUUID()}`}, 'acct_test', 1500, 30, 200, 'succeeded')`;
    await sql`insert into public.gated_content (app_id, workspace_id, content_id, body) values (${app}, ${ws}, 'welcome', 'secret')`;
    await sql`insert into public.credit_grants (workspace_id, amount, source, period, plan_id) values (${ws}, 30, 'plan', current_date, 'free')`;
    await sql`insert into public.ai_usage (workspace_id, kind, model) values (${ws}, 'build', 'test')`;
    await sql`insert into public.stripe_accounts (workspace_id, stripe_account_id) values (${ws}, ${`acct_${randomUUID()}`})`;
  }

  // One row for tenant A in every remaining tenant table, so isolation tests have something to hide.
  const buyer = randomUUID();
  await sql`insert into auth.users (id, email) values (${buyer}, ${`buyer-${buyer}@x.test`})`;
  await sql`insert into public.app_members (app_id, workspace_id, user_id, stripe_status) values (${appA}, ${wsA}, ${buyer}, 'active')`;
  await sql`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${appA}, ${wsA}, ${va!.id}, false)`;
  await sql`insert into public.moderation_flags (app_id, workspace_id, category, decision, model) values (${appA}, ${wsA}, 'none', 'allow', 'test')`;
  await sql`insert into public.audit_log (workspace_id, actor, action) values (${wsA}, ${userA}, 'seed')`;
  await sql`insert into public.referrals (referrer_workspace_id, referred_workspace_id) values (${wsA}, ${wsB})`;

  return { userA, userB, member, wsA, wsB, appA, appB, versionA: va!.id as string, planA: pa!.id as string };
}
