-- CP-INTRACOM-NATIVE-01B production migration.
-- Source: supabase/migration-candidates/intracom-command-receipt-recovery.sql
-- Source Git blob: 94e6ab68f40fc1838307f758b019cd718b5e08f3
-- Production ledger version: 20261208050000.
-- Adds actor-scoped receipt lookup; does not change existing role or grant assignments.

-- CP-INTRACOM-NATIVE-01B: recover an ambiguous command after reload or browser closure.
-- The opaque request UUID is the only value persisted by the browser.
-- The existing signed submit advisory lock is reused so a lookup waits for an
-- in-flight command to commit or roll back before returning found/not-found.
begin;

create function intracom.signed_receipt(w uuid,k uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
  u uuid:=intracom.require_actor(w);
  prior intracom.command_receipt%rowtype;
  row_data intracom.thread%rowtype;
begin
  if k is null then
    raise exception 'Command receipt identifier is required' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(w::text||u::text||k::text,0));

  select * into prior
  from intracom.command_receipt c
  where c.workspace_id=w and c.actor_id=u and c.request_id=k;

  if not found then
    return jsonb_build_object(
      'contract','intracom-command-receipt-v1',
      'workspaceId',w,
      'requestId',k,
      'found',false,
      'response',null
    );
  end if;

  if prior.response is null then
    raise exception 'Command receipt is incomplete' using errcode='XX000';
  end if;

  select * into row_data
  from intracom.thread x
  where x.workspace_id=w and x.id=(prior.response->>'threadId')::uuid
  for update;

  if not found or not intracom.can_read(w,u,row_data.department_id) then
    raise exception 'Thread unavailable' using errcode='P0002';
  end if;

  return jsonb_build_object(
    'contract','intracom-command-receipt-v1',
    'workspaceId',w,
    'requestId',k,
    'found',true,
    'response',prior.response||jsonb_build_object('replayed',true)
  );
end $$;

create function public.intracom_receipt_v1(p_workspace_id uuid,p_request_id uuid)
returns jsonb
language sql volatile security invoker set search_path='' as $$
  select intracom.signed_receipt(p_workspace_id,p_request_id)
$$;

revoke all on function intracom.signed_receipt(uuid,uuid)
  from public,anon,authenticated,service_role;
revoke all on function public.intracom_receipt_v1(uuid,uuid)
  from public,anon,authenticated,service_role;

grant execute on function intracom.signed_receipt(uuid,uuid),
  public.intracom_receipt_v1(uuid,uuid) to authenticated;

commit;
