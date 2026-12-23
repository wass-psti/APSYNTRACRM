-- CP-NATIVE-ACCESS-SPLIT-02D.5 — INACTIVE CANDIDATE, NOT APPLIED.
-- Dedicated ordinary Material Sourcing entry. No board grants, data writes,
-- pricing/procurement changes, role changes, or replacement record storage.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $preflight$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b
    WHERE b.id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'
      AND b.workspace_id='00000000-0000-4000-8000-000000000001'
      AND b.name='Material Request Hub' AND b.status='active'
      AND b.archived_at IS NULL AND b.trashed_at IS NULL)
 OR NOT EXISTS (SELECT 1 FROM public.work_board_groups g
    WHERE g.id='21566a87-b287-4a61-b521-bb233956e09e'
      AND g.board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99' AND g.title='Main group')
 THEN RAISE EXCEPTION 'Canonical Material Sourcing scope changed' USING ERRCODE='55000'; END IF;
 IF md5(pg_get_functiondef('public.apsyntra_scoped_module_role(text,uuid,uuid)'::regprocedure))
    IS DISTINCT FROM '5a6f274a40551affd9d9fcd4de597917'
 OR md5(pg_get_functiondef('public.has_module_access(text,uuid)'::regprocedure))
    IS DISTINCT FROM '55f17ab0c1b7907e365f16c871042fb2'
 OR md5(pg_get_functiondef('public.module_role_for(text,uuid)'::regprocedure))
    IS DISTINCT FROM '3dd78236e2c4d9ecece756074a4feb6a'
 OR md5(pg_get_functiondef('public.work_board_access(uuid,text)'::regprocedure))
    IS DISTINCT FROM '6a7c23c439e8c59d7883bc8f59d66d08'
 OR md5(pg_get_functiondef('public.mrh_sourcing_board_viewer_read(uuid,uuid)'::regprocedure))
    IS DISTINCT FROM '0ed49d6485eca38ef120b83989a78079'
 THEN RAISE EXCEPTION 'Existing entitlement or commercial contract changed' USING ERRCODE='55000'; END IF;
END $preflight$;

CREATE FUNCTION private.mrh_native_ordinary_page(
 p_after_position integer, p_after_id uuid, p_limit integer
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $function$
DECLARE
 v_actor uuid:=auth.uid();
 v_workspace constant uuid:='00000000-0000-4000-8000-000000000001';
 v_board constant uuid:='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
 v_group constant uuid:='21566a87-b287-4a61-b521-bb233956e09e';
 v_role text;
 v_result jsonb;
BEGIN
 IF v_actor IS NULL OR public.current_workspace_id(v_actor) IS DISTINCT FROM v_workspace
 OR NOT EXISTS (SELECT 1 FROM public.workspace_members w JOIN public.profiles p ON p.id=w.user_id
    WHERE w.user_id=v_actor AND w.workspace_id=v_workspace AND w.active IS TRUE AND p.status='active')
 OR public.has_module_access('material-request-hub',v_actor) IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Material Sourcing application access denied' USING ERRCODE='42501'; END IF;
 v_role:=public.module_role_for('material-request-hub',v_actor);
 IF v_role IS NULL THEN RAISE EXCEPTION 'Material Sourcing role unavailable' USING ERRCODE='42501'; END IF;
 IF (p_after_position IS NULL) <> (p_after_id IS NULL) OR p_after_position<0
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 500
 THEN RAISE EXCEPTION 'Invalid page cursor or limit' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.work_boards b
   JOIN public.work_board_groups g ON g.board_id=b.id
   WHERE b.id=v_board AND b.workspace_id=v_workspace AND b.name='Material Request Hub'
   AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND g.id=v_group AND g.title='Main group')
 THEN RAISE EXCEPTION 'Canonical Material Sourcing board unavailable' USING ERRCODE='P0002'; END IF;

 WITH allowed_columns AS MATERIALIZED (
   SELECT c.id,c.name,c.data_type,c.column_key,c.position,c.system_key,c.visible
   FROM public.work_board_columns c
   JOIN (VALUES
     ('915dea1d-1020-4145-b92b-2d3e6c9e8d9d'::uuid,'Quantity','number'),
     ('df7cd0aa-b8cf-4270-bda3-74d8a77ee391'::uuid,'Source Type','dropdown'),
     ('2e352c27-b36a-47bf-8bb3-915fa96145e8'::uuid,'Material description','long_text'),
     ('a6058349-5c17-4bc3-be68-88602eb84e96'::uuid,'Brand','text'),
     ('8c2e21ac-4df8-47a3-8d61-ddfd6bbd8abf'::uuid,'RFQ Ref No','text'),
     ('0645d313-9384-4c1f-9931-4dfb4e7bba59'::uuid,'Date required','date'),
     ('c48bc718-49a4-49c5-a813-76c0ad1dd276'::uuid,'Leadtime in Weeks','number')
   ) AS a(id,name,data_type) ON a.id=c.id AND a.name=c.name AND a.data_type=c.data_type
   WHERE c.board_id=v_board AND c.visible IS TRUE AND c.system_key IS NULL
 ), candidates AS MATERIALIZED (
   SELECT i.id,i.board_id,i.group_id,i.title,i.position,i.archived_at,i.created_at,i.updated_at
   FROM public.work_board_items i
   WHERE i.board_id=v_board AND i.group_id=v_group
     AND (p_after_position IS NULL OR (i.position,i.id)>(p_after_position,p_after_id))
   ORDER BY i.position,i.id LIMIT p_limit+1
 ), page AS MATERIALIZED (
   SELECT * FROM candidates ORDER BY position,id LIMIT p_limit
 ), tail AS (
   SELECT position,id FROM page ORDER BY position DESC,id DESC LIMIT 1
 ), counts AS (
   SELECT count(*) total_count,count(*) FILTER (WHERE archived_at IS NULL) active_count,
     count(*) FILTER (WHERE archived_at IS NOT NULL) archived_count
   FROM public.work_board_items WHERE board_id=v_board AND group_id=v_group
 )
 SELECT jsonb_build_object(
   'contract','mrh-native-ordinary-v1','userId',v_actor,'workspaceId',v_workspace,'role',v_role,
   'boardView',coalesce(public.work_board_access(v_board,'view'),false),
   'board',jsonb_build_object('id',v_board,'workspace_id',v_workspace,'name','Material Request Hub','status','active'),
   'groups',jsonb_build_array(jsonb_build_object('id',v_group,'board_id',v_board,'title','Main group')),
   'columns',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.position,c.id) FROM allowed_columns c),'[]'::jsonb),
   'items',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.position,i.id) FROM page i),'[]'::jsonb),
   'values',coalesce((SELECT jsonb_agg(jsonb_build_object('item_id',v.item_id,'column_id',v.column_id,
        'value',v.value,'updated_at',v.updated_at) ORDER BY v.item_id,v.column_id)
     FROM page i JOIN public.work_board_item_values v ON v.item_id=i.id
     JOIN allowed_columns c ON c.id=v.column_id
     WHERE (c.data_type='number' AND jsonb_typeof(v.value)='number')
        OR (c.data_type<>'number' AND jsonb_typeof(v.value)='string')),'[]'::jsonb),
   'counts',to_jsonb(counts),
   'has_more',(SELECT count(*)>p_limit FROM candidates),
   'next_cursor',CASE WHEN (SELECT count(*)>p_limit FROM candidates)
     THEN (SELECT jsonb_build_object('position',position,'id',id) FROM tail) ELSE NULL END
 ) INTO v_result FROM counts;
 RETURN v_result;
END $function$;
REVOKE ALL ON FUNCTION private.mrh_native_ordinary_page(integer,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.mrh_native_ordinary_page(integer,uuid,integer) TO authenticated;

CREATE FUNCTION public.mrh_native_ordinary_page(
 p_after_position integer DEFAULT NULL,p_after_id uuid DEFAULT NULL,p_limit integer DEFAULT 200
) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $function$
 SELECT private.mrh_native_ordinary_page(p_after_position,p_after_id,p_limit);
$function$;
REVOKE ALL ON FUNCTION public.mrh_native_ordinary_page(integer,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mrh_native_ordinary_page(integer,uuid,integer) TO authenticated;
COMMIT;
