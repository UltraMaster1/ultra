-- Ultra M1 schema. Tenant key: workspace_id. RLS on every table, policies per command, deny by default.
-- Writes to billing, access, payments and publish state happen only through the service role or
-- security-definer functions that check the caller. See PLAN.md §3.

create extension if not exists pgcrypto;

-- ───────────────────────── Tables ─────────────────────────

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  owner_user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'owner' check (role in ('owner')),
  primary key (workspace_id, user_id)
);

create table public.apps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  status text not null default 'draft' check (status in ('draft', 'published', 'suspended')),
  published_version_id uuid,
  custom_domain text unique,
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);

create table public.app_spec_versions (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  version integer not null check (version > 0),
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and pg_column_size(spec) < 262144),
  schema_version integer not null check (schema_version > 0),
  created_by text not null check (created_by in ('ai', 'founder')),
  created_at timestamptz not null default now(),
  unique (app_id, version),
  unique (id, app_id),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

alter table public.apps
  add constraint apps_published_version_fk
  foreign key (published_version_id, id) references public.app_spec_versions (id, app_id);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now(),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

create table public.stripe_accounts (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  stripe_account_id text not null unique,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.app_plans (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  name text not null check (char_length(name) between 1 and 30),
  amount_cents bigint not null check (amount_cents between 100 and 10000000),
  currency text not null default 'usd' check (currency = 'usd'),
  interval text not null check (interval in ('month', 'year', 'one_time')),
  stripe_price_id text unique,
  active boolean not null default true,
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

create table public.app_members (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  app_plan_id uuid references public.app_plans (id),
  stripe_status text check (stripe_status in ('active', 'trialing', 'past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired', 'paused', 'refunded', 'disputed')),
  cancel_at_period_end boolean not null default false,
  current_period_end timestamptz,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  created_at timestamptz not null default now(),
  unique (app_id, user_id),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  stripe_object_id text not null unique,
  amount_cents bigint not null check (amount_cents >= 0),
  fee_cents bigint not null check (fee_cents >= 0 and fee_cents <= amount_cents),
  currency text not null default 'usd' check (currency = 'usd'),
  status text not null check (status in ('succeeded', 'refunded', 'partially_refunded', 'disputed')),
  created_at timestamptz not null default now(),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

create table public.subscriptions (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  plan_id text not null default 'free' check (plan_id in ('free', 'builder', 'pro')),
  billing_interval text check (billing_interval in ('month', 'year')),
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  status text not null default 'active',
  grace_until timestamptz
);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete cascade,
  kind text not null check (kind in ('build', 'edit', 'free_fix', 'classify', 'clarify')),
  model text not null,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cached_tokens integer not null default 0 check (cached_tokens >= 0),
  cost_micro_usd bigint not null default 0 check (cost_micro_usd >= 0),
  created_at timestamptz not null default now()
);

create table public.credit_grants (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  amount integer not null,
  source text not null check (source in ('plan', 'topup', 'fix_refund')),
  period date not null,
  created_at timestamptz not null default now()
);

create table public.security_checks (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  version_id uuid not null,
  passed boolean not null,
  findings jsonb not null default '[]',
  created_at timestamptz not null default now(),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade,
  foreign key (version_id, app_id) references public.app_spec_versions (id, app_id) on delete cascade
);

create table public.moderation_flags (
  id bigint generated always as identity primary key,
  app_id uuid not null,
  workspace_id uuid not null,
  version_id uuid,
  category text not null,
  decision text not null check (decision in ('allow', 'block', 'review')),
  model text not null,
  created_at timestamptz not null default now(),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete set null,
  actor uuid,
  action text not null,
  target text,
  created_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  referrer_workspace_id uuid not null references public.workspaces (id) on delete cascade,
  referred_workspace_id uuid not null unique references public.workspaces (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'qualified', 'rewarded')),
  created_at timestamptz not null default now(),
  check (referrer_workspace_id <> referred_workspace_id)
);

create table public.gated_content (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null,
  workspace_id uuid not null,
  content_id text not null check (content_id ~ '^[a-z0-9-]{1,64}$'),
  body text check (char_length(body) <= 100000),
  storage_path text check (storage_path ~ '^[a-z0-9/_.-]{1,300}$'),
  required_plan_ids uuid[] not null default '{}',
  unique (app_id, content_id),
  foreign key (app_id, workspace_id) references public.apps (id, workspace_id) on delete cascade
);

-- Service-role-only tables (no tenant key; no policies = no access for anon/authenticated).
create table public.stripe_events (
  event_id text primary key,
  type text not null,
  source text not null check (source in ('connect', 'billing')),
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table public.anon_drafts (
  id uuid primary key default gen_random_uuid(),
  cookie_hash text not null unique,
  spec jsonb check (spec is null or (jsonb_typeof(spec) = 'object' and pg_column_size(spec) < 262144)),
  ai_calls integer not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);

create table public.rate_limits (
  key text primary key,
  tokens double precision not null,
  updated_at timestamptz not null default now()
);

create index on public.apps (workspace_id);
create index on public.app_spec_versions (app_id, version desc);
create index on public.chat_messages (app_id, created_at);
create index on public.app_members (user_id);
create index on public.payments (workspace_id, created_at desc);
create index on public.ai_usage (workspace_id, created_at desc);

-- ───────────────────────── Helpers ─────────────────────────

create function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create function public.has_content_access(p_app uuid, p_required uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.app_members am
    where am.app_id = p_app
      and am.user_id = (select auth.uid())
      and am.stripe_status in ('active', 'trialing', 'past_due')
      and (am.current_period_end is null or am.current_period_end > now())
      and (cardinality(p_required) = 0 or am.app_plan_id = any (p_required))
  );
$$;

create function public.is_reserved_slug(s text) returns boolean
language sql immutable set search_path = '' as $$
  select s = any (array[
    'www','app','api','admin','studio','status','docs','mail','help','support','blog','legal','static',
    'assets','cdn','preview','ultra','login','signin','sign-in','signup','account','accounts','secure',
    'verify','billing','pay','payments','auth','oauth','security','official','team','root'
  ]) or s like 'ultra-%' or s like '%-ultra';
$$;

alter table public.apps add constraint apps_slug_not_reserved check (not public.is_reserved_slug(slug));

-- ───────────────────────── Functions (the only write paths for state) ─────────────────────────

create function public.create_workspace(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  ws uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.workspaces (name, owner_user_id) values (p_name, uid) returning id into ws;
  insert into public.workspace_members (workspace_id, user_id) values (ws, uid);
  insert into public.subscriptions (workspace_id) values (ws);
  return ws;
end;
$$;

create function public.publish_app(p_app uuid, p_version uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.apps%rowtype;
begin
  select * into a from public.apps where id = p_app for update;
  if not found or not public.is_member(a.workspace_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if a.status = 'suspended' then raise exception 'app is suspended' using errcode = '42501'; end if;
  if not exists (select 1 from public.app_spec_versions v where v.id = p_version and v.app_id = p_app) then
    raise exception 'version does not belong to app' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.security_checks c
    where c.version_id = p_version and c.app_id = p_app and c.passed
      and c.created_at > now() - interval '15 minutes'
      and c.created_at = (select max(c2.created_at) from public.security_checks c2 where c2.version_id = p_version)
  ) then
    raise exception 'security check has not passed for this version' using errcode = '42501';
  end if;
  update public.apps set status = 'published', published_version_id = p_version where id = p_app;
  insert into public.audit_log (workspace_id, actor, action, target)
  values (a.workspace_id, (select auth.uid()), 'publish', p_app::text || ':' || p_version::text);
end;
$$;

create function public.unpublish_app(p_app uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.apps%rowtype;
begin
  select * into a from public.apps where id = p_app for update;
  if not found or not public.is_member(a.workspace_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if a.status = 'suspended' then raise exception 'app is suspended' using errcode = '42501'; end if;
  update public.apps set status = 'draft', published_version_id = null where id = p_app;
  insert into public.audit_log (workspace_id, actor, action, target)
  values (a.workspace_id, (select auth.uid()), 'unpublish', p_app::text);
end;
$$;

-- Service role only (admin server actions).
create function public.admin_set_suspended(p_app uuid, p_suspended boolean, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.apps
  set status = case when p_suspended then 'suspended' else 'draft' end,
      published_version_id = case when p_suspended then published_version_id else null end
  where id = p_app;
  insert into public.audit_log (workspace_id, actor, action, target)
  select workspace_id, p_actor, case when p_suspended then 'suspend' else 'unsuspend' end, p_app::text
  from public.apps where id = p_app;
end;
$$;

-- Atomic token bucket. Returns true if `p_cost` tokens were taken. Service role only.
create function public.rate_limit_take(p_key text, p_capacity double precision, p_refill_per_sec double precision, p_cost double precision default 1)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  t double precision;
begin
  if p_capacity <= 0 or p_refill_per_sec < 0 or p_cost <= 0 then raise exception 'bad limiter args'; end if;
  insert into public.rate_limits (key, tokens, updated_at) values (p_key, p_capacity, now())
  on conflict (key) do nothing;
  select least(p_capacity, r.tokens + extract(epoch from (now() - r.updated_at)) * p_refill_per_sec)
    into t from public.rate_limits r where r.key = p_key for update;
  if t < p_cost then
    update public.rate_limits set tokens = t, updated_at = now() where key = p_key;
    return false;
  end if;
  update public.rate_limits set tokens = t - p_cost, updated_at = now() where key = p_key;
  return true;
end;
$$;

-- ───────────────────────── Privileges ─────────────────────────
-- Supabase grants everything to anon/authenticated by default. Take it all back, then grant narrowly.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

grant select on public.workspaces, public.workspace_members, public.apps, public.app_spec_versions,
  public.chat_messages, public.stripe_accounts, public.app_plans, public.app_members, public.payments,
  public.subscriptions, public.ai_usage, public.credit_grants, public.security_checks,
  public.moderation_flags, public.audit_log, public.referrals, public.gated_content
  to authenticated;

grant update (name) on public.workspaces to authenticated;
grant insert (workspace_id, name, slug) on public.apps to authenticated;
grant update (name) on public.apps to authenticated;
grant insert (app_id, workspace_id, version, spec, schema_version, created_by) on public.app_spec_versions to authenticated;
grant insert (app_id, workspace_id, role, content) on public.chat_messages to authenticated;
grant insert (app_id, workspace_id, content_id, body, storage_path, required_plan_ids),
      update (body, storage_path, required_plan_ids),
      delete on public.gated_content to authenticated;

grant execute on function public.is_member(uuid), public.has_content_access(uuid, uuid[]), public.is_reserved_slug(text),
  public.create_workspace(text), public.publish_app(uuid, uuid), public.unpublish_app(uuid)
  to authenticated;

-- ───────────────────────── Row level security ─────────────────────────

do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

create policy ws_select on public.workspaces for select to authenticated using (public.is_member(id));
create policy ws_update on public.workspaces for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

create policy wm_select on public.workspace_members for select to authenticated
  using (user_id = (select auth.uid()) or public.is_member(workspace_id));

create policy apps_select on public.apps for select to authenticated using (public.is_member(workspace_id));
create policy apps_insert on public.apps for insert to authenticated with check (public.is_member(workspace_id));
create policy apps_update on public.apps for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

create policy asv_select on public.app_spec_versions for select to authenticated using (public.is_member(workspace_id));
create policy asv_insert on public.app_spec_versions for insert to authenticated with check (public.is_member(workspace_id));

create policy chat_select on public.chat_messages for select to authenticated using (public.is_member(workspace_id));
create policy chat_insert on public.chat_messages for insert to authenticated with check (public.is_member(workspace_id));

create policy sa_select on public.stripe_accounts for select to authenticated using (public.is_member(workspace_id));
create policy ap_select on public.app_plans for select to authenticated using (public.is_member(workspace_id));
create policy pay_select on public.payments for select to authenticated using (public.is_member(workspace_id));
create policy sub_select on public.subscriptions for select to authenticated using (public.is_member(workspace_id));
create policy ai_select on public.ai_usage for select to authenticated using (public.is_member(workspace_id));
create policy cg_select on public.credit_grants for select to authenticated using (public.is_member(workspace_id));
create policy sc_select on public.security_checks for select to authenticated using (public.is_member(workspace_id));
create policy mf_select on public.moderation_flags for select to authenticated using (public.is_member(workspace_id));
create policy al_select on public.audit_log for select to authenticated using (public.is_member(workspace_id));
create policy ref_select on public.referrals for select to authenticated using (public.is_member(referrer_workspace_id));

create policy am_select on public.app_members for select to authenticated
  using (public.is_member(workspace_id) or user_id = (select auth.uid()));

create policy gc_select on public.gated_content for select to authenticated
  using (public.is_member(workspace_id) or public.has_content_access(app_id, required_plan_ids));
create policy gc_insert on public.gated_content for insert to authenticated with check (public.is_member(workspace_id));
create policy gc_update on public.gated_content for update to authenticated using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy gc_delete on public.gated_content for delete to authenticated using (public.is_member(workspace_id));
