-- DISPOSABLE CANDIDATE ONLY. No production activation. New read-only RPC;
-- native setup's actual source and authorization remain unchanged.
BEGIN;
DO $guard$
DECLARE x record; p record;
BEGIN
 FOR x IN SELECT * FROM (VALUES
  ('public.current_workspace_id(uuid)','09728696993bcbafa966acf39fcc69e3','{postgres=X/postgres,authenticated=X/postgres}',true),
  ('private.wm_board_config_session_active()','a56f98bfe3c2ac0e74f76eb3f504323f','{postgres=X/postgres}',true),
  ('private.wm_r142_ordinary_board_v1(uuid,text)','9fce951b55ceb684e2b67abb47ad86d8','{postgres=X/postgres}',true),
  ('public.wm_board_connect_setup_v1(uuid,uuid,uuid[])','0d9956f97d59a470cfc49b85af9330f5','{postgres=X/postgres,authenticated=X/postgres}',true),
  ('public.wm_add_board_column(uuid,text,text,jsonb)','e9e68029ca986d196ac79c24eb040031','{postgres=X/postgres}',true)
 ) q(sig,body,acl,secdef) LOOP
  SELECT prosrc,proacl,prosecdef,proowner INTO p FROM pg_catalog.pg_proc WHERE oid=pg_catalog.to_regprocedure(x.sig);
  IF NOT FOUND OR (CASE WHEN x.sig='public.wm_board_connect_setup_v1(uuid,uuid,uuid[])' THEN md5(replace(p.prosrc,chr(13)||chr(10),chr(10))) ELSE md5(p.prosrc) END) IS DISTINCT FROM x.body OR p.proacl::text IS DISTINCT FROM x.acl
  OR p.prosecdef IS DISTINCT FROM x.secdef OR pg_get_userbyid(p.proowner)<>'postgres'
  THEN RAISE EXCEPTION 'Prospective Connect source mismatch: %',x.sig; END IF;
 END LOOP;
END $guard$;
-- Exact native reciprocal name algorithm; no target writes and no column list/count
-- exposed. Scope checked before probing collisions. The preview is NOT a reservation.
CREATE FUNCTION private.wm_spreadsheet_connect_prospective_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_name text,p_source_position integer,p_targets uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $body$
DECLARE a uuid:=auth.uid(); t uuid; target public.work_boards%ROWTYPE;
 n integer; nm text; summary jsonb:='[]'::jsonb;
BEGIN
 IF a IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR p_workspace_id IS NULL OR public.current_workspace_id(a) IS DISTINCT FROM p_workspace_id
 THEN RAISE EXCEPTION 'Signed import workspace denied' USING ERRCODE='42501'; END IF;
 IF p_request_id IS NULL OR char_length(btrim(coalesce(p_board_name,''))) NOT BETWEEN 1 AND 120
 OR p_source_position IS NULL OR p_source_position NOT BETWEEN 0 AND 29
 OR p_targets IS NULL OR cardinality(p_targets) NOT BETWEEN 1 AND 10
 OR array_position(p_targets,NULL) IS NOT NULL
 OR cardinality(p_targets)<>(SELECT count(DISTINCT x) FROM unnest(p_targets) x)
 THEN RAISE EXCEPTION 'Invalid reviewed Connect targets' USING ERRCODE='22023'; END IF;
 -- Deny the complete request before inspecting any target details. No hidden board,
 -- row or column count can be inferred from a mixed authorized/foreign response.
 IF EXISTS(SELECT 1 FROM unnest(p_targets) AS ids(id)
 WHERE NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=ids.id AND b.workspace_id=p_workspace_id)
 OR private.wm_r142_ordinary_board_v1(ids.id,'edit') IS DISTINCT FROM TRUE)
 THEN RAISE EXCEPTION 'Target Board setup access denied' USING ERRCODE='42501'; END IF;
 FOR t IN SELECT x FROM unnest(p_targets) x ORDER BY x LOOP
  SELECT * INTO STRICT target FROM public.work_boards b WHERE b.id=t AND b.workspace_id=p_workspace_id;
  IF (SELECT count(*) FROM public.work_board_columns c WHERE c.board_id=t)>=30
  THEN RAISE EXCEPTION 'Target Board has no available column slot' USING ERRCODE='PT409'; END IF;
  n:=1; nm:=left(btrim(p_board_name),80);
  WHILE EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=t AND lower(c.name)=lower(nm)) LOOP
   nm:=left(btrim(p_board_name),75)||' '||n; n:=n+1;
  END LOOP;
  summary:=summary||jsonb_build_array(jsonb_build_object('boardId',t,'name',target.name,
   'expectedRevision',target.updated_at,'oneAvailableSlot',true,'reciprocalName',nm));
 END LOOP;
 RETURN jsonb_build_object('contract','wm-spreadsheet-connect-prospective-v2','workspaceId',p_workspace_id,
  'requestId',p_request_id,'prospectiveBoardName',btrim(p_board_name),'sourcePosition',p_source_position,'targets',summary);
END $body$;
REVOKE ALL ON FUNCTION private.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[]) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.wm_spreadsheet_connect_prospective_v2(
 p_workspace_id uuid,p_request_id uuid,p_board_name text,p_source_position integer,p_targets uuid[])
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $body$
 SELECT private.wm_spreadsheet_connect_prospective_v2(p_workspace_id,p_request_id,p_board_name,p_source_position,p_targets)
$body$;
REVOKE ALL ON FUNCTION public.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[]) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.wm_spreadsheet_connect_prospective_v2(uuid,uuid,text,integer,uuid[]) TO authenticated;
COMMIT;
