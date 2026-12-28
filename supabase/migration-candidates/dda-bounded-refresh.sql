-- CP-GLOBAL-REFRESH-02G: disposable candidate only; do not activate in production.
-- A small complete snapshot can be refreshed safely. Larger workspaces keep the
-- existing foreground read and recovery; never return a truncated Tasks/Insights
-- dataset as if it were complete. All caps are background budgets, not access rules.
begin;
-- Keep planner preferences scoped only to cap probes. With stale statistics
-- after a bulk insert, a bitmap scan + top-N sort otherwise reads every
-- matching row before LIMIT. Existing workspace-prefixed PKs support ordered
-- cap+1 traversal. The full snapshot keeps its ordinary query planner.
create function dda.refresh_capacity(p_workspace_id uuid,p_tasks boolean)
returns text language plpgsql stable security invoker set search_path=''
set enable_seqscan=off set enable_bitmapscan=off set enable_sort=off as $capacity$
begin
 if not p_tasks then
  if exists(select 1 from dda.department d where d.workspace_id=p_workspace_id order by d.id offset 128 limit 1)
    or exists(select 1 from dda.person p where p.workspace_id=p_workspace_id order by p.id offset 256 limit 1)
    or exists(select 1 from dda.category c where c.workspace_id=p_workspace_id order by c.id offset 128 limit 1)
    or exists(select 1 from agt.person p where p.workspace_id=p_workspace_id order by p.user_id offset 256 limit 1)
    or exists(select 1 from public.workspace_members m where m.workspace_id=p_workspace_id order by m.user_id offset 256 limit 1) then
    return 'directory-capacity';
  end if;
 else
  if exists(select 1 from dda.activity a where a.workspace_id=p_workspace_id order by a.id offset 50 limit 1) then
    return 'task-capacity';
  end if;
  if exists(select 1 from dda.activity_event e where e.workspace_id=p_workspace_id order by e.request_id offset 500 limit 1) then
    return 'history-capacity';
  end if;
  if exists(select 1 from dda.activity a where a.workspace_id=p_workspace_id and cardinality(a.owner_ids)>32)
    or exists(select 1 from dda.activity_event e where e.workspace_id=p_workspace_id and
      (octet_length(e.before_record::text)>16384 or octet_length(e.after_record::text)>16384)) then
    return 'record-capacity';
  end if;
 end if;
 return null;
end $capacity$;
revoke all on function dda.refresh_capacity(uuid,boolean) from public,anon,authenticated,service_role;

create function dda.signed_refresh(p_workspace_id uuid,p_known_revision bigint,p_known_directory_digest text)
returns jsonb language plpgsql stable security definer set search_path='' as $refresh$
declare
  actor uuid;
  revision bigint;
  directory jsonb;
  categories jsonb;
  digest text;
  response jsonb;
  candidate jsonb;
  capacity text;
begin
  actor:=dda.require_actor(p_workspace_id);
  perform private.apsyntra_auxiliary_require_access(p_workspace_id,actor,'daily-department-activity');
  if p_known_revision<0 or (p_known_directory_digest is not null and p_known_directory_digest !~ '^[0-9a-f]{64}$') then
    raise exception 'Invalid DDA refresh cursor' using errcode='22023';
  end if;
  select coalesce((select s.revision from dda.workspace_state s where s.workspace_id=p_workspace_id),0) into revision;
  response:=jsonb_build_object('contract','dda-refresh-v1','workspaceId',p_workspace_id,'actorId',actor,'revision',revision);
  -- At most cap+1 rows per key-scoped source. The unassigned projection is a
  -- UNION of AGT people and workspace memberships, so cap both raw sources
  -- BEFORE computing the existing exact projection (including inactive rows).
  capacity:=dda.refresh_capacity(p_workspace_id,false);
  if capacity is not null then
    return response||jsonb_build_object('state','manual','reason',capacity);
  end if;
  -- Exactly match dda.snapshot's ordering and fields. The external unassigned
  -- roster can change independently of workspace_state.revision.
  directory:=jsonb_build_object(
    'departments',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'name',d.name,'parentId',d.parent_id,'short',d.abbreviation) order by d.name,d.id)
      from dda.department d where d.workspace_id=p_workspace_id),'[]'::jsonb),
    'people',coalesce((select jsonb_agg(dda.person_json(p) order by p.name,p.id)
      from dda.person p where p.workspace_id=p_workspace_id),'[]'::jsonb),
    'unassigned',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name) order by u.name,u.id)
      from dda.unassigned_people(p_workspace_id) u),'[]'::jsonb));
  categories:=coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'name',c.name) order by c.name,c.id)
    from dda.category c where c.workspace_id=p_workspace_id),'[]'::jsonb);
  digest:=encode(sha256(convert_to(jsonb_build_object('directory',directory,'categories',categories)::text,'UTF8')),'hex');
  response:=response||jsonb_build_object('directoryDigest',digest);
  if p_known_revision is not distinct from revision and p_known_directory_digest is not distinct from digest then
    return response||jsonb_build_object('state','unchanged');
  end if;
  -- Current UI derives grouping, filters and Insights from the complete task
  -- dataset. On a changed token, preflight all sources of the full snapshot,
  -- in the SAME STABLE MVCC read, then reuse that authoritative projection.
  capacity:=dda.refresh_capacity(p_workspace_id,true);
  if capacity is not null then
    return response||jsonb_build_object('state','manual','reason',capacity);
  end if;
  candidate:=dda.snapshot(p_workspace_id);
  -- Hard response ceiling; only checked after bounded rows/history.
  if octet_length(candidate::text)>262144 then
    return response||jsonb_build_object('state','manual','reason','payload-capacity');
  end if;
  return response||jsonb_build_object('state','changed','snapshot',candidate);
end $refresh$;

-- Follow the existing private-definer/public-invoker boundary. Do not grant
-- direct table visibility or any additional mutation access.
create function public.dda_refresh_v1(p_workspace_id uuid,p_known_revision bigint,p_known_directory_digest text)
returns jsonb language sql stable security invoker set search_path='' as $rpc$
  select dda.signed_refresh(p_workspace_id,p_known_revision,p_known_directory_digest)
$rpc$;
revoke all on function dda.signed_refresh(uuid,bigint,text),public.dda_refresh_v1(uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function dda.signed_refresh(uuid,bigint,text),public.dda_refresh_v1(uuid,bigint,text) to authenticated;
commit;
