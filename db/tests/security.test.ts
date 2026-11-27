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
const SERVICE_ONLY = ["stripe_events", "anon_drafts", "rate_limits"] as const;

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
  it("tenant B sees none of tenant A's rows in any table", async () => {
    for (const t of TENANT_TABLES) {
      const col = t === "workspaces" ? "id" : t === "referrals" ? "referrer_workspace_id" : "workspace_id";
      const rows = await as(s.userB, (tx) => tx.unsafe(`select 1 from public.${t} where ${col} = $1`, [s.wsA]));
      expect(rows.length, t).toBe(0);
    }
  });

  it("tenant A does see its own rows", async () => {
    const rows = await as(s.userA, (tx) => tx`select id from public.apps`);
    expect(rows.map((r) => r.id)).toEqual([s.appA]);
  });

  it("B cannot create an app in A's workspace", async () => {
    const msg = await refused(s.userB, (tx) => tx`insert into public.apps (workspace_id, name, slug) values (${s.wsA}, 'x', 'sneaky-app')`);
    expect(msg).toMatch(/row-level security/);
  });

  it("B cannot attach a spec version to A's app via its own workspace id", async () => {
    const msg = await refused(s.userB, (tx) => tx`insert into public.app_spec_versions (app_id, workspace_id, version, spec, schema_version, created_by)
      values (${s.appA}, ${s.wsB}, 9, ${tx.json({})}, 1, 'founder')`);
    expect(msg).toMatch(/foreign key|row-level security/);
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
    ["grant own credits", (tx, x) => tx`insert into public.credit_grants (workspace_id, amount, source, period) values (${x.wsA}, 9999, 'topup', current_date)`],
    ["fake a payment", (tx, x) => tx`insert into public.payments (app_id, workspace_id, stripe_object_id, amount_cents, fee_cents, status) values (${x.appA}, ${x.wsA}, 'pi_fake', 100, 0, 'succeeded')`],
    ["edit a payment", (tx, x) => tx`update public.payments set fee_cents = 0 where workspace_id = ${x.wsA}`],
    ["grant a member access", (tx, x) => tx`insert into public.app_members (app_id, workspace_id, user_id, stripe_status) values (${x.appA}, ${x.wsA}, ${x.member}, 'active')`],
    ["publish by flipping status", (tx, x) => tx`update public.apps set status = 'published' where id = ${x.appA}`],
    ["point live at a version", (tx, x) => tx`update public.apps set published_version_id = ${x.versionA} where id = ${x.appA}`],
    ["insert an app already published", (tx, x) => tx`insert into public.apps (workspace_id, name, slug, status) values (${x.wsA}, 'x', 'pre-published', 'published')`],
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
    for (const slug of ["admin", "login", "ultra", "ultra-pay", "pay-ultra"]) {
      const msg = await refused(s.userA, (tx) => tx`insert into public.apps (workspace_id, name, slug) values (${s.wsA}, 'x', ${slug})`);
      expect(msg, slug).toMatch(/check constraint|not_reserved/);
    }
  });

  it("malformed slugs are rejected", async () => {
    for (const slug of ["a", "-abc", "abc-", "ABC", "a_b", "x".repeat(41)]) {
      const msg = await refused(s.userA, (tx) => tx`insert into public.apps (workspace_id, name, slug) values (${s.wsA}, 'x', ${slug})`);
      expect(msg, slug).toMatch(/check constraint/);
    }
  });
});
