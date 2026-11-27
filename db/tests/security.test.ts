import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, refused, seed, sql, type Seed } from "./helpers";

let s: Seed;
beforeAll(async () => {
  s = await seed();
});
afterAll(async () => {
  await sql.end();
});

const TENANT_TABLES = [
  "workspaces", "workspace_members", "apps", "app_spec_versions", "chat_messages", "stripe_accounts",
  "app_plans", "app_members", "payments", "subscriptions", "ai_usage", "credit_grants", "security_checks",
  "moderation_flags", "audit_log", "referrals", "gated_content",
] as const;
const SERVICE_ONLY = ["stripe_events", "anon_drafts", "rate_limits", "plan_limits"] as const;

describe("row level security is on everywhere", () => {
  it("every public table has RLS enabled", async () => {
    const rows = await sql`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`;
    expect(rows.map((r) => r.relname)).toEqual([]);
  });

  it("anon cannot read any table", async () => {
    for (const t of [...TENANT_TABLES, ...SERVICE_ONLY]) {
      const msg = await refused("anon", (tx) => tx.unsafe(`select 1 from public.${t} limit 1`));
      expect(msg, t).toMatch(/permission denied/);
    }
  });

  it("authenticated users cannot read service-only tables", async () => {
    for (const t of SERVICE_ONLY) {
      const msg = await refused(s.userA, (tx) => tx.unsafe(`select 1 from public.${t} limit 1`));
      expect(msg, t).toMatch(/permission denied/);
    }
  });
});

describe("tenant isolation", () => {
  const colOf = (t: string) => (t === "workspaces" ? "id" : t === "referrals" ? "referrer_workspace_id" : "workspace_id");

  it("positive control: tenant A sees its own row in every tenant table", async () => {
    for (const t of TENANT_TABLES) {
      const rows = await as(s.userA, (tx) => tx.unsafe(`select 1 from public.${t} where ${colOf(t)} = $1`, [s.wsA]));
      expect(rows.length, t).toBeGreaterThan(0);
    }
  });

  it("tenant B sees none of tenant A's rows in any table", async () => {
    for (const t of TENANT_TABLES) {
      const rows = await as(s.userB, (tx) => tx.unsafe(`select 1 from public.${t} where ${colOf(t)} = $1`, [s.wsA]));
      expect(rows.length, t).toBe(0);
    }
  });

  it("every tenant table is covered by the isolation tests", async () => {
    const all = await sql`select tablename from pg_tables where schemaname = 'public'`;
    const covered = new Set<string>([...TENANT_TABLES, ...SERVICE_ONLY]);
    expect(all.map((r) => r.tablename as string).filter((t) => !covered.has(t))).toEqual([]);
  });

  it("tenant A does see its own rows", async () => {
    const rows = await as(s.userA, (tx) => tx`select id from public.apps`);
    expect(rows.map((r) => r.id)).toEqual([s.appA]);
  });

  it("B cannot create an app in A's workspace", async () => {
    const msg = await refused(s.userB, (tx) => tx`select public.create_app(${s.wsA}, 'x', 'sneaky-app')`);
    expect(msg).toMatch(/not allowed/);
  });

  it("B cannot attach a spec version to A's app via its own workspace id", async () => {
    const msg = await refused(s.userB, (tx) => tx`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by)
      values (${s.appA}, ${s.wsB}, 9, ${tx.json({})}, 1, 'founder')`);
    expect(msg).toMatch(/permission denied/);
  });

  it("B cannot rename A's app or workspace (zero rows touched)", async () => {
    const r1 = await as(s.userB, (tx) => tx`update public.apps set name = 'pwned' where id = ${s.appA} returning id`);
    const r2 = await as(s.userB, (tx) => tx`update public.workspaces set name = 'pwned' where id = ${s.wsA} returning id`);
    expect(r1.length + r2.length).toBe(0);
  });
});

describe("founders cannot write billing, access, money or publish state", () => {
  const forbidden: Array<[string, (tx: Parameters<Parameters<typeof as>[1]>[0], x: Seed) => Promise<unknown>]> = [
    ["upgrade own plan", (tx, x) => tx`update public.subscriptions set plan_id = 'pro' where workspace_id = ${x.wsA}`],
    ["grant own credits", (tx, x) => tx`insert into public.credit_grants (workspace_id, amount, source, period, stripe_object_id) values (${x.wsA}, 9999, 'topup', current_date, 'cs_fake')`],
    ["fake a payment", (tx, x) => tx`insert into public.payments (app_id, workspace_id, stripe_object_id, stripe_account_id, amount_cents, fee_cents, fee_rate_bps, status) values (${x.appA}, ${x.wsA}, 'pi_fake', 'acct', 100, 0, 0, 'succeeded')`],
    ["edit a payment", (tx, x) => tx`update public.payments set fee_cents = 0 where workspace_id = ${x.wsA}`],
    ["grant a member access", (tx, x) => tx`insert into public.app_members (app_id, workspace_id, user_id, stripe_status) values (${x.appA}, ${x.wsA}, ${x.member}, 'active')`],
    ["publish by flipping status", (tx, x) => tx`update public.apps set status = 'published' where id = ${x.appA}`],
    ["point live at a version", (tx, x) => tx`update public.apps set published_version_id = ${x.versionA} where id = ${x.appA}`],
    ["insert an app directly (skipping plan limits)", (tx, x) => tx`insert into public.apps (workspace_id, name, slug) values (${x.wsA}, 'x', 'direct-insert')`],
    ["write a spec version directly (skipping validation)", (tx, x) => tx`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by) values (${x.appA}, ${x.wsA}, 2, '{}', 999, 'ai')`],
    ["forge an assistant chat message", (tx, x) => tx`insert into public.chat_messages (app_id, workspace_id, role, content) values (${x.appA}, ${x.wsA}, 'assistant', 'ok')`],
    ["read plan limits", (tx) => tx`select * from public.plan_limits`],
    ["rewrite a spec version", (tx, x) => tx`update public.app_spec_versions set spec = '{}' where id = ${x.versionA}`],
    ["delete a spec version", (tx, x) => tx`delete from public.app_spec_versions where id = ${x.versionA}`],
    ["forge a security check", (tx, x) => tx`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${x.appA}, ${x.wsA}, ${x.versionA}, true)`],
    ["mark Stripe charges enabled", (tx, x) => tx`update public.stripe_accounts set charges_enabled = true where workspace_id = ${x.wsA}`],
    ["create a plan price", (tx, x) => tx`insert into public.app_plans (app_id, workspace_id, name, amount_cents, interval) values (${x.appA}, ${x.wsA}, 'x', 100, 'month')`],
    ["log fake AI usage", (tx, x) => tx`insert into public.ai_usage (workspace_id, kind, model) values (${x.wsA}, 'build', 'x')`],
    ["write the audit log", (tx, x) => tx`insert into public.audit_log (workspace_id, action) values (${x.wsA}, 'x')`],
    ["record a Stripe event", (tx) => tx`insert into public.stripe_events (event_id, type, source) values ('evt_x', 'x', 'connect')`],
    ["suspend or unsuspend via admin function", (tx, x) => tx`select public.admin_set_suspended(${x.appA}, false, ${x.userA})`],
    ["use the rate limiter directly", (tx) => tx`select public.rate_limit_take('k', 10, 1, 1)`],
    ["spend an anonymous draft's AI calls", (tx) => tx`select public.anon_draft_take_call(gen_random_uuid(), 99)`],
    ["refund an anonymous draft's AI calls", (tx) => tx`select public.anon_draft_refund_call(gen_random_uuid())`],
    ["create a second workspace member", (tx, x) => tx`insert into public.workspace_members (workspace_id, user_id) values (${x.wsA}, ${x.member})`],
  ];

  for (const [name, stmt] of forbidden) {
    it(`refuses: ${name}`, async () => {
      const msg = await refused(s.userA, (tx) => stmt(tx, s));
      expect(msg).toMatch(/permission denied|row-level security/);
    });
  }
});

describe("publishing goes through the security gate", () => {
  it("refuses to publish without a passing security check", async () => {
    const msg = await refused(s.userA, (tx) => tx`select public.publish_app(${s.appA}, ${s.versionA})`);
    expect(msg).toMatch(/security check/);
  });

  it("publishes once a fresh passing check exists, and logs it", async () => {
    await sql`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${s.appA}, ${s.wsA}, ${s.versionA}, true)`;
    await as(s.userA, async (tx) => {
      await tx`select public.publish_app(${s.appA}, ${s.versionA})`;
      const [app] = await tx`select status, published_version_id from public.apps where id = ${s.appA}`;
      expect(app).toMatchObject({ status: "published", published_version_id: s.versionA });
      const log = await tx`select action from public.audit_log where target like ${s.appA + "%"}`;
      expect(log.map((r) => r.action)).toContain("publish");
    });
  });

  it("a later failing check blocks publishing again", async () => {
    await sql`insert into public.security_checks (app_id, workspace_id, version_id, passed, created_at)
      values (${s.appA}, ${s.wsA}, ${s.versionA}, false, now() + interval '1 second')`;
    const msg = await refused(s.userA, (tx) => tx`select public.publish_app(${s.appA}, ${s.versionA})`);
    expect(msg).toMatch(/security check/);
  });

  it("another tenant cannot publish or unpublish my app", async () => {
    expect(await refused(s.userB, (tx) => tx`select public.publish_app(${s.appA}, ${s.versionA})`)).toMatch(/not allowed/);
    expect(await refused(s.userB, (tx) => tx`select public.unpublish_app(${s.appA})`)).toMatch(/not allowed/);
  });

  it("a suspended app cannot be republished or unpublished by its founder", async () => {
    await sql.begin(async (tx) => {
      await tx`update public.apps set status = 'suspended' where id = ${s.appB}`;
    });
    const [v] = await sql`select id from public.app_spec_versions where app_id = ${s.appB}`;
    await sql`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${s.appB}, ${s.wsB}, ${v!.id}, true)`;
    expect(await refused(s.userB, (tx) => tx`select public.publish_app(${s.appB}, ${v!.id})`)).toMatch(/suspended/);
    expect(await refused(s.userB, (tx) => tx`select public.unpublish_app(${s.appB})`)).toMatch(/suspended/);
  });

  it("a version from another app cannot be published", async () => {
    const [vb] = await sql`select id from public.app_spec_versions where app_id = ${s.appB}`;
    const msg = await refused(s.userA, (tx) => tx`select public.publish_app(${s.appA}, ${vb!.id})`);
    expect(msg).toMatch(/does not belong/);
  });
});

describe("paid content is only readable by paying members", () => {
  beforeAll(async () => {
    await sql`update public.apps set status = 'published' where id = ${s.appA}`;
  });
  const readWelcome = (who: string) =>
    as(who, (tx) => tx`select body from public.gated_content where app_id = ${s.appA} and content_id = 'welcome'`);

  it("a signed-in non-member cannot read it", async () => {
    expect((await readWelcome(s.member)).length).toBe(0);
  });

  for (const [status, periodEnd, allowed] of [
    ["active", "now() + interval '1 day'", true],
    ["trialing", "now() + interval '1 day'", true],
    ["past_due", "now() + interval '1 day'", true],
    ["active", "now() - interval '1 day'", false],
    ["canceled", "now() + interval '1 day'", false],
    ["unpaid", "now() + interval '1 day'", false],
    ["refunded", "null", false],
    ["disputed", "null", false],
    ["incomplete_expired", "null", false],
  ] as const) {
    it(`${status} (period end ${periodEnd}) → ${allowed ? "allowed" : "denied"}`, async () => {
      await sql`delete from public.app_members where user_id = ${s.member}`;
      await sql.unsafe(
        `insert into public.app_members (app_id, workspace_id, user_id, app_plan_id, stripe_status, current_period_end)
         values ($1, $2, $3, $4, $5, ${periodEnd})`,
        [s.appA, s.wsA, s.member, s.planA, status],
      );
      expect((await readWelcome(s.member)).length).toBe(allowed ? 1 : 0);
    });
  }

  it("membership of app A grants nothing in app B", async () => {
    const rows = await as(s.member, (tx) => tx`select 1 from public.gated_content where app_id = ${s.appB}`);
    expect(rows.length).toBe(0);
  });

  it("a member sees only their own membership row and no founder data", async () => {
    const own = await as(s.member, (tx) => tx`select user_id from public.app_members`);
    expect(own.every((r) => r.user_id === s.member)).toBe(true);
    const apps = await as(s.member, (tx) => tx`select 1 from public.apps`);
    expect(apps.length).toBe(0);
  });

  it("required plans are enforced", async () => {
    await sql`delete from public.app_members where user_id = ${s.member}`;
    await sql`insert into public.app_members (app_id, workspace_id, user_id, app_plan_id, stripe_status)
      values (${s.appA}, ${s.wsA}, ${s.member}, ${s.planA}, 'active')`;
    await sql`insert into public.gated_content (app_id, workspace_id, content_id, body, required_plan_ids)
      values (${s.appA}, ${s.wsA}, 'vip', 'vip', ${"{" + crypto.randomUUID() + "}"}::uuid[]),
             (${s.appA}, ${s.wsA}, 'mine', 'mine', ${"{" + s.planA + "}"}::uuid[])`;
    const vip = await as(s.member, (tx) => tx`select 1 from public.gated_content where app_id = ${s.appA} and content_id = 'vip'`);
    const mine = await as(s.member, (tx) => tx`select 1 from public.gated_content where app_id = ${s.appA} and content_id = 'mine'`);
    expect(vip.length).toBe(0);
    expect(mine.length).toBe(1);
  });
});

describe("anonymous drafts", () => {
  it("AI calls are taken atomically up to the cap, refunded, and refused once expired", async () => {
    const out = await as("service_role", async (tx) => {
      const [d] = await tx`insert into public.anon_drafts (cookie_hash) values (${crypto.randomUUID()}) returning id`;
      const takes: boolean[] = [];
      for (let i = 0; i < 3; i++) takes.push((await tx`select public.anon_draft_take_call(${d!.id}, 2) as ok`)[0]!.ok as boolean);
      await tx`select public.anon_draft_refund_call(${d!.id})`;
      takes.push((await tx`select public.anon_draft_take_call(${d!.id}, 2) as ok`)[0]!.ok as boolean);
      await tx`update public.anon_drafts set expires_at = now() - interval '1 second', ai_calls = 0 where id = ${d!.id}`;
      takes.push((await tx`select public.anon_draft_take_call(${d!.id}, 2) as ok`)[0]!.ok as boolean);
      return takes;
    });
    expect(out).toEqual([true, true, false, true, false]);
  });

  it("no real app may take a draft-<id> slug", async () => {
    const [r] = await as("service_role", (tx) => tx`select public.is_reserved_slug('draft-abc') as a, public.is_reserved_slug('drafthouse') as b`);
    expect([r!.a, r!.b]).toEqual([true, false]);
  });
});

describe("rate limiter and slugs", () => {
  it("service role can take tokens until the bucket is empty", async () => {
    const key = `test:${crypto.randomUUID()}`;
    const results = await as("service_role", async (tx) => {
      const out: boolean[] = [];
      for (let i = 0; i < 4; i++) {
        const [r] = await tx`select public.rate_limit_take(${key}, 3, 0, 1) as ok`;
        out.push(r!.ok as boolean);
      }
      return out;
    });
    expect(results).toEqual([true, true, true, false]);
  });

  it("reserved and brand-confusable slugs are rejected", async () => {
    await sql`update public.subscriptions set plan_id = 'pro' where workspace_id = ${s.wsA}`;
    for (const slug of ["admin", "login", "ultra", "ultra-pay", "pay-ultra", "getultra", "ultrapay", "ultraapps", "myultra", "u1tra-login", "stripe-billing", "password-reset", "apple-support"]) {
      const msg = await refused(s.userA, (tx) => tx`select public.create_app(${s.wsA}, 'x', ${slug})`);
      expect(msg, slug).toMatch(/check constraint|not_reserved/);
    }
    await sql`update public.subscriptions set plan_id = 'free' where workspace_id = ${s.wsA}`;
  });

  it("malformed slugs are rejected", async () => {
    await sql`update public.subscriptions set plan_id = 'pro' where workspace_id = ${s.wsA}`;
    for (const slug of ["a", "-abc", "abc-", "ABC", "a_b", "x".repeat(41)]) {
      const msg = await refused(s.userA, (tx) => tx`select public.create_app(${s.wsA}, 'x', ${slug})`);
      expect(msg, slug).toMatch(/check constraint/);
    }
    await sql`update public.subscriptions set plan_id = 'free' where workspace_id = ${s.wsA}`;
  });
});


describe("red-team regressions (M1 review)", () => {
  it("free plan stops at one app; paid plans follow plan_limits", async () => {
    const msg = await refused(s.userA, (tx) => tx`select public.create_app(${s.wsA}, 'Second', ${"second-" + crypto.randomUUID().slice(0, 6)})`);
    expect(msg).toMatch(/app limit reached/);
    await sql`update public.subscriptions set plan_id = 'builder' where workspace_id = ${s.wsA}`;
    await as(s.userA, async (tx) => {
      await tx`select public.create_app(${s.wsA}, 'Two', ${"two-" + crypto.randomUUID().slice(0, 6)})`;
      await tx`select public.create_app(${s.wsA}, 'Three', ${"three-" + crypto.randomUUID().slice(0, 6)})`;
      await expect(tx`select public.create_app(${s.wsA}, 'Four', ${"four-" + crypto.randomUUID().slice(0, 6)})`).rejects.toThrow(/app limit reached/);
    });
    await sql`update public.subscriptions set plan_id = 'free' where workspace_id = ${s.wsA}`;
  });

  it("a taken slug gives a plain message", async () => {
    await sql`update public.subscriptions set plan_id = 'pro' where workspace_id = ${s.wsB}`;
    const [{ slug }] = (await sql`select slug from public.apps where id = ${s.appA}`) as unknown as [{ slug: string }];
    const msg = await refused(s.userB, (tx) => tx`select public.create_app(${s.wsB}, 'x', ${slug})`);
    expect(msg).toBe("that address is taken");
    await sql`update public.subscriptions set plan_id = 'free' where workspace_id = ${s.wsB}`;
  });

  it("storage paths must sit under the app's own folder, with no '..'", async () => {
    const ok = `${s.wsA}/${s.appA}/files/guide.pdf`;
    await sql`insert into public.gated_content (app_id, workspace_id, content_id, storage_path) values (${s.appA}, ${s.wsA}, 'file-ok', ${ok})`;
    for (const bad of [`${s.wsB}/${s.appB}/secret.pdf`, `${s.wsA}/${s.appA}/../${s.appB}/x.pdf`, `${s.wsA}/${s.appA}/./x`, "a.pdf", `${s.wsA}/${s.appA}/UPPER.pdf`]) {
      const msg = await refused(s.userA, (tx) => tx`insert into public.gated_content (app_id, workspace_id, content_id, storage_path) values (${s.appA}, ${s.wsA}, 'bad', ${bad})`);
      expect(msg, bad).toMatch(/check constraint/);
    }
  });

  it("a failing check written in the same transaction as a passing one still blocks publish", async () => {
    const [v] = await sql`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by)
      values (${s.appA}, ${s.wsA}, 50, '{}', 1, 'ai') returning id`;
    await sql.begin(async (tx) => {
      await tx`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${s.appA}, ${s.wsA}, ${v!.id}, true)`;
      await tx`insert into public.security_checks (app_id, workspace_id, version_id, passed) values (${s.appA}, ${s.wsA}, ${v!.id}, false)`;
    });
    const msg = await refused(s.userA, (tx) => tx`select public.publish_app(${s.appA}, ${v!.id})`);
    expect(msg).toMatch(/security check/);
  });

  it("tables and functions created later are not exposed to anon or authenticated", async () => {
    await sql`create table public.zz_future (id int)`;
    await sql`create function public.zz_future_fn() returns int language sql as 'select 1'`;
    try {
      const grants = await sql`select grantee, privilege_type from information_schema.role_table_grants
        where table_schema = 'public' and table_name = 'zz_future' and grantee in ('anon', 'authenticated')`;
      expect(grants).toEqual([]);
      const [fn] = await sql`select has_function_privilege('anon', 'public.zz_future_fn()', 'execute') as anon,
        has_function_privilege('authenticated', 'public.zz_future_fn()', 'execute') as auth`;
      expect(fn).toMatchObject({ anon: false, auth: false });
    } finally {
      await sql`drop table public.zz_future`;
      await sql`drop function public.zz_future_fn()`;
    }
  });

  it("no table grants anything to anon, and no function is executable by anon", async () => {
    const tables = await sql`select table_name from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'`;
    expect(tables).toEqual([]);
    const fns = await sql`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')`;
    expect(fns).toEqual([]);
  });

  it("a plan credit grant can't be counted twice for the same plan and period", async () => {
    const msg = await refused("service_role", (tx) => tx`insert into public.credit_grants (workspace_id, amount, source, period, plan_id) values (${s.wsA}, 30, 'plan', current_date, 'free')`);
    expect(msg).toMatch(/duplicate key/);
  });

  it("a mid-month upgrade can add the new plan's grant once", async () => {
    await as("service_role", async (tx) => {
      await tx`insert into public.credit_grants (workspace_id, amount, source, period, plan_id) values (${s.wsA}, 270, 'plan', current_date, 'builder')`;
      await expect(tx`insert into public.credit_grants (workspace_id, amount, source, period, plan_id) values (${s.wsA}, 270, 'plan', current_date, 'builder')`).rejects.toThrow(/duplicate key/);
    });
  });

  it("a plan grant must name its plan", async () => {
    expect(await refused("service_role", (tx) => tx`insert into public.credit_grants (workspace_id, amount, source, period) values (${s.wsA}, 30, 'plan', current_date - 40)`)).toMatch(/check constraint/);
  });

  it("an unpaid or canceled plan falls back to Free app limits", async () => {
    for (const status of ["canceled", "unpaid", "incomplete_expired"]) {
      await sql`update public.subscriptions set plan_id = 'pro', status = ${status} where workspace_id = ${s.wsA}`;
      const msg = await refused(s.userA, (tx) => tx`select public.create_app(${s.wsA}, 'x', ${"lapsed-" + crypto.randomUUID().slice(0, 6)})`);
      expect(msg, status).toMatch(/app limit reached/);
    }
    await sql`update public.subscriptions set plan_id = 'pro', status = 'past_due' where workspace_id = ${s.wsA}`;
    await as(s.userA, (tx) => tx`select public.create_app(${s.wsA}, 'x', ${"grace-" + crypto.randomUUID().slice(0, 6)})`);
    await sql`update public.subscriptions set plan_id = 'free', status = 'active' where workspace_id = ${s.wsA}`;
  });

  it("the money ledger refuses impossible rows", async () => {
    expect(await refused("service_role", (tx) => tx`update public.subscriptions set status = 'whatever' where workspace_id = ${s.wsA}`)).toMatch(/check constraint/);
    expect(await refused("service_role", (tx) => tx`update public.payments set amount_refunded_cents = amount_cents + 1 where workspace_id = ${s.wsA}`)).toMatch(/check constraint/);
    expect(await refused("service_role", (tx) => tx`update public.payments set fee_rate_bps = 10001 where workspace_id = ${s.wsA}`)).toMatch(/check constraint/);
    const [pb] = await sql`insert into public.app_plans (app_id, workspace_id, name, amount_cents, interval) values (${s.appB}, ${s.wsB}, 'Other', 900, 'month') returning id`;
    expect(await refused("service_role", (tx) => tx`update public.payments set app_plan_id = ${pb!.id} where workspace_id = ${s.wsA}`)).toMatch(/foreign key/);
    const [mb] = await sql`insert into public.app_members (app_id, workspace_id, user_id, stripe_status) values (${s.appB}, ${s.wsB}, ${s.userA}, 'active') returning id`;
    expect(await refused("service_role", (tx) => tx`update public.payments set app_member_id = ${mb!.id} where workspace_id = ${s.wsA}`)).toMatch(/foreign key/);
  });

  it("ordinary business names that only resemble risky words are allowed", async () => {
    await sql`update public.subscriptions set plan_id = 'pro' where workspace_id = ${s.wsA}`;
    await as(s.userA, async (tx) => {
      for (const slug of ["ultrasound-clinic", "apple-orchard", "reset-fitness", "support-group"]) {
        await tx`select public.create_app(${s.wsA}, 'x', ${slug})`;
      }
    });
    await sql`update public.subscriptions set plan_id = 'free' where workspace_id = ${s.wsA}`;
  });

  it("credit grants must be positive and top-ups need a Stripe id", async () => {
    expect(await refused("service_role", (tx) => tx`insert into public.credit_grants (workspace_id, amount, source, period) values (${s.wsA}, -5, 'fix_refund', current_date)`)).toMatch(/check constraint/);
    expect(await refused("service_role", (tx) => tx`insert into public.credit_grants (workspace_id, amount, source, period) values (${s.wsA}, 50, 'topup', current_date)`)).toMatch(/check constraint/);
  });

  it("a membership can't point at another app's plan", async () => {
    const [pb] = await sql`insert into public.app_plans (app_id, workspace_id, name, amount_cents, interval) values (${s.appB}, ${s.wsB}, 'B', 500, 'month') returning id`;
    const msg = await refused("service_role", (tx) => tx`insert into public.app_members (app_id, workspace_id, user_id, app_plan_id, stripe_status) values (${s.appA}, ${s.wsA}, ${s.userB}, ${pb!.id}, 'active')`);
    expect(msg).toMatch(/foreign key/);
  });

  it("paid members lose access while an app is suspended or unpublished", async () => {
    await sql`delete from public.app_members where user_id = ${s.member}`;
    await sql`insert into public.app_members (app_id, workspace_id, user_id, app_plan_id, stripe_status) values (${s.appA}, ${s.wsA}, ${s.member}, ${s.planA}, 'active')`;
    const read = () => as(s.member, (tx) => tx`select 1 from public.gated_content where app_id = ${s.appA} and content_id = 'welcome'`);
    await sql`update public.apps set status = 'published' where id = ${s.appA}`;
    expect((await read()).length).toBe(1);
    await sql`update public.apps set status = 'suspended' where id = ${s.appA}`;
    expect((await read()).length).toBe(0);
    await sql`update public.apps set status = 'draft' where id = ${s.appA}`;
    expect((await read()).length).toBe(0);
  });

  it("anonymous sign-ins can't create a workspace", async () => {
    const anonUser = crypto.randomUUID();
    await sql`insert into auth.users (id) values (${anonUser})`;
    const msg = await sql
      .begin(async (tx) => {
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: anonUser, is_anonymous: true })}, true)`;
        await tx`select set_config('role', 'authenticated', true)`;
        await tx`select public.create_workspace('x')`;
        return "created";
      })
      .catch((e: Error) => e.message);
    expect(msg).toMatch(/sign in with an email/);
  });
});

describe("published-address lookup used by the email hook", () => {
  it("is true only for a published app, and only callable by the service role", async () => {
    const [app] = await sql`select slug, status from public.apps where id = ${s.appB}`;
    await sql`update public.apps set status = 'published' where id = ${s.appB}`;
    const yes = await as("service_role", (tx) => tx`select public.is_published_slug(${app!.slug}) as ok`);
    expect(yes[0]!.ok).toBe(true);
    await sql`update public.apps set status = 'draft' where id = ${s.appB}`;
    const no = await as("service_role", (tx) => tx`select public.is_published_slug(${app!.slug}) as ok`);
    expect(no[0]!.ok).toBe(false);
    const none = await as("service_role", (tx) => tx`select public.is_published_slug('no-such-app') as ok`);
    expect(none[0]!.ok).toBe(false);
    expect(await refused(s.userA, (tx) => tx`select public.is_published_slug('x')`)).toMatch(/permission denied/);
    await sql`update public.apps set status = ${app!.status} where id = ${s.appB}`;
  });
});

describe("advisor hardening (migration 20261127010000)", () => {
  it("policy helpers are not reachable through the public API schema", async () => {
    const exposed = await sql`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prosecdef and has_function_privilege('authenticated', p.oid, 'execute')
      order by 1`;
    expect(exposed.map((r) => r.proname)).toEqual(["create_app", "create_workspace", "publish_app", "unpublish_app"]);
  });

  it("every foreign key has a covering index", async () => {
    const missing = await sql`
      select c.conrelid::regclass::text as tbl, c.conname
      from pg_constraint c
      where c.contype = 'f' and c.connamespace = 'public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid
            and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] @> c.conkey
            and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] <@ c.conkey
        )`;
    expect(missing).toEqual([]);
  });
});
