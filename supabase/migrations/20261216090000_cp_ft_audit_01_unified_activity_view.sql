-- CP-FT-AUDIT-01: one chronological activity history for FuelTrans Support.
--
-- Audit Logs reads public.fueltrans_audit_events, which is written only by the
-- Role Configuration and Station Manager RPCs. Every ticket claim, status change,
-- resolution and deletion is recorded by a separate trigger into
-- public.fueltrans_ticket_events_v2. The page therefore showed roughly half of
-- what happened in the application.
--
-- This adds a read-only union view over both, so one query returns one ordered
-- history. Nothing is duplicated and no event payload is copied: the view reads
-- the existing tables in place.
--
-- SECURITY. The view is security_invoker, so each base table's own RLS decides
-- what a caller sees, exactly as it does today:
--   * fueltrans_audit_events       -> FuelTrans admins only
--   * fueltrans_ticket_events_v2   -> admins, or anyone who may view that ticket
-- The view grants nothing new. An admin sees both halves; a non-admin sees only
-- ticket events for tickets already visible to them.
--
-- Additive only. No existing table, policy, function, trigger or row is altered
-- or dropped. Safe to re-run.

begin;

-- Chronological reads. Neither table was indexed for "newest first in this
-- workspace" -- the existing indexes are (workspace_id, ticket_id, id desc) and
-- partial indexes on actor/target -- so without these the view would sort the
-- whole history on every page.
create index if not exists fueltrans_audit_events_workspace_time_idx
  on public.fueltrans_audit_events (workspace_id, occurred_at desc, id desc);

create index if not exists fueltrans_ticket_events_v2_workspace_time_idx
  on public.fueltrans_ticket_events_v2 (workspace_id, recorded_at desc, id desc);

create or replace view public.fueltrans_activity_v1
with (security_invoker = true) as
  select
    'audit'::text                                   as source,
    'audit:' || a.id::text                          as id,
    a.workspace_id                                  as workspace_id,
    a.occurred_at                                   as occurred_at,
    a.actor_user_id                                 as actor_user_id,
    a.event_type                                    as event_type,
    coalesce(nullif(btrim(a.action), ''), a.event_type) as action,
    a.user_name                                     as subject,
    null::text                                      as ticket_id,
    a.details                                       as details
  from public.fueltrans_audit_events a
  union all
  select
    'ticket'::text,
    'ticket:' || e.id::text,
    e.workspace_id,
    e.recorded_at,
    e.actor_user_id,
    e.event_type,
    case e.event_type
      when 'ticket.created' then 'Ticket created'
      when 'ticket.deleted' then 'Ticket deleted'
      when 'ticket.status_changed' then
        coalesce(e.before_state ->> 'status', '—') || ' → ' || coalesce(e.after_state ->> 'status', '—')
      when 'ticket.assignment_changed' then 'Assignment changed'
      when 'ticket.archive_changed' then
        case when coalesce((e.after_state ->> 'archived')::boolean, false)
             then 'Ticket archived' else 'Ticket restored from archive' end
      else 'Ticket updated'
    end,
    null::text,
    e.ticket_id,
    jsonb_strip_nulls(jsonb_build_object('before', e.before_state, 'after', e.after_state))
  from public.fueltrans_ticket_events_v2 e;

comment on view public.fueltrans_activity_v1 is
  'CP-FT-AUDIT-01. Read-only union of fueltrans_audit_events and fueltrans_ticket_events_v2, newest first by occurred_at. security_invoker: each base table''s RLS applies unchanged. Grants no access of its own.';

revoke all on public.fueltrans_activity_v1 from public, anon;
grant select on public.fueltrans_activity_v1 to authenticated;

commit;

notify pgrst, 'reload schema';

-- Verification: expect one row, all true.
select
  to_regclass('public.fueltrans_activity_v1') is not null                       as activity_view,
  (select c.relrowsecurity
     from pg_class c where c.oid = 'public.fueltrans_audit_events'::regclass)   as audit_rls_still_on,
  (select c.relrowsecurity
     from pg_class c where c.oid = 'public.fueltrans_ticket_events_v2'::regclass) as ticket_rls_still_on,
  (select count(*) = 1
     from pg_class c
     join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'fueltrans_activity_v1'
       and c.reloptions @> array['security_invoker=true'])                      as security_invoker_set,
  to_regclass('public.fueltrans_audit_events') is not null                      as audit_table_intact,
  has_table_privilege('authenticated', 'public.fueltrans_activity_v1', 'SELECT') as activity_grant;
