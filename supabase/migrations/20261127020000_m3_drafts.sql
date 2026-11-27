-- M3: anonymous drafts. Atomic per-draft AI call accounting (so concurrent requests can't
-- overspend), and the draft-<id> preview namespace is reserved from real app slugs.

create or replace function public.is_reserved_slug(s text) returns boolean
language sql immutable set search_path = '' as $$
  select s = any (array[
    'www','app','api','admin','studio','status','docs','mail','help','support','blog','legal','static',
    'assets','cdn','preview','ultra','login','signin','sign-in','signup','account','accounts','secure',
    'verify','billing','pay','payments','auth','oauth','security','official','team','root'
  ])
  or s ~ '(^|-)(get|my|go|try|use|the)?(ultra|u1tra|ultr4|vltra)(s|app|apps|pay|hq|team|support|help|login|official)?($|-)'
  or s ~ '(^|-)(login|log-in|signin|sign-in|password|passwd|verify|verification|appleid|paypal|stripe)($|-)'
  or s ~ '(ultra|u1tra|ultr4|vltra)(verify|billing|secure|security|account|accounts|admin|signin|login|support|help|pay|payment|payments|official|reset|wallet|bank|id|refund|recovery)|(verify|billing|secure|security|account|admin|signin|login|support|help|pay|payment|payments|official|reset|wallet|bank|refund)(ultra|u1tra|ultr4|vltra)|paypal|(^|-)stripe'
  or (s ~ '(^|-)(apple|google|microsoft|amazon|meta|facebook|instagram|whatsapp|chase|wellsfargo|bankofamerica)($|-)'
      and s ~ '(^|-)(support|help|billing|invoice|payment|payments|pay|secure|security|account|accounts|admin|official|reset|bank|wallet|refund|recovery|id)($|-)')
  -- Draft previews are addressed as draft-<id>: no real app may take that shape.
  or s ~ '^draft-';
$$;
-- end is_reserved_slug

create function public.anon_draft_take_call(p_id uuid, p_max integer) returns boolean
language sql security definer set search_path = '' as $$
  with u as (
    update public.anon_drafts set ai_calls = ai_calls + 1
    where id = p_id and ai_calls < p_max and expires_at > now()
    returning 1
  )
  select exists (select 1 from u);
$$;

create function public.anon_draft_refund_call(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.anon_drafts set ai_calls = greatest(ai_calls - 1, 0) where id = p_id;
$$;

revoke execute on function public.anon_draft_take_call(uuid, integer) from public, anon, authenticated;
revoke execute on function public.anon_draft_refund_call(uuid) from public, anon, authenticated;
grant execute on function public.anon_draft_take_call(uuid, integer) to service_role;
grant execute on function public.anon_draft_refund_call(uuid) to service_role;

create index if not exists anon_drafts_expires_at on public.anon_drafts (expires_at);
