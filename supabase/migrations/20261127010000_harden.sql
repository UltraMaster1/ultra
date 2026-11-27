-- Hardening after Supabase's security and performance advisors on the live database (M1).

-- 1. Helpers used only by row-level-security policies move to a schema the API does not expose,
--    so they can't be called as /rest/v1/rpc/* endpoints. Policies reference functions by OID,
--    so they keep working after the move.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

alter function public.my_workspace_ids() set schema private;
alter function public.has_content_access(uuid, uuid[]) set schema private;

-- Only security-definer functions (running as the owner) call these; signed-in users never need them.
revoke execute on function public.is_member(uuid) from authenticated;
revoke execute on function public.is_reserved_slug(text) from authenticated;

-- 2. Covering indexes for every foreign key (also speeds up tenant-scoped reads).
create index if not exists app_members_app_ws_idx on public.app_members (app_id, workspace_id);
create index if not exists app_members_plan_app_idx on public.app_members (app_plan_id, app_id);
create index if not exists app_plans_app_ws_idx on public.app_plans (app_id, workspace_id);
create index if not exists app_spec_versions_app_ws_idx on public.app_spec_versions (app_id, workspace_id);
create index if not exists apps_published_version_idx on public.apps (published_version_id, id);
create index if not exists audit_log_workspace_idx on public.audit_log (workspace_id);
create index if not exists chat_messages_app_ws_idx on public.chat_messages (app_id, workspace_id);
create index if not exists gated_content_app_ws_idx on public.gated_content (app_id, workspace_id);
create index if not exists moderation_flags_app_ws_idx on public.moderation_flags (app_id, workspace_id);
create index if not exists payments_app_ws_idx on public.payments (app_id, workspace_id);
create index if not exists payments_member_app_idx on public.payments (app_member_id, app_id);
create index if not exists payments_plan_app_idx on public.payments (app_plan_id, app_id);
create index if not exists referrals_referrer_idx on public.referrals (referrer_workspace_id);
create index if not exists security_checks_app_ws_idx on public.security_checks (app_id, workspace_id);
create index if not exists security_checks_version_app_idx on public.security_checks (version_id, app_id);
create index if not exists workspace_members_user_idx on public.workspace_members (user_id);
