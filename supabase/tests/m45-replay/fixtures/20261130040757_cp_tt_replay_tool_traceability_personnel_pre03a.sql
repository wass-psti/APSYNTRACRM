-- CP-TT-CRM-02A.8 disposable-only Tool Traceability pre-03A function state.
-- The 20261130040758 role-policy migration validates the original production
-- personnel-management function before replacing it with the policy-aware
-- implementation. Restore the exact source retained in the CP-03A production
-- baseline acceptance record; CREATE OR REPLACE preserves its existing ACL.
BEGIN;

DO $personnel_preflight$
BEGIN
 IF to_regprocedure('public.tool_traceability_personnel_manage_v2(uuid,text,text,text,text,boolean,bigint)') IS NULL THEN
  RAISE EXCEPTION 'Tool Traceability personnel function prerequisite is missing';
 END IF;
END;
$personnel_preflight$;

CREATE OR REPLACE FUNCTION public.tool_traceability_personnel_manage_v2(p_workspace_id uuid, p_person_id text, p_name text, p_person_role text, p_team text, p_active boolean, p_expected_version bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private', 'pg_temp'
AS $function$
DECLARE v_actor uuid:=auth.uid();v_row public.tool_traceability_personnel_v2%rowtype;v_id text;v_count integer;
BEGIN
 IF v_actor IS NULL OR p_workspace_id IS NULL OR NOT private.tool_traceability_can_manage(p_workspace_id) THEN
  RAISE EXCEPTION 'Only active module ADMIN/LOGISTICS may manage personnel' USING ERRCODE='42501';END IF;
 IF p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 2 AND 160 OR p_person_role NOT IN ('Team Leader','Team Member') OR
 p_team IS NULL OR length(trim(p_team)) NOT BETWEEN 2 AND 100 OR p_active IS NULL THEN
  RAISE EXCEPTION 'Invalid personnel data' USING ERRCODE='22023';END IF;
 IF p_person_id IS NULL THEN
  IF p_expected_version IS NOT NULL OR p_active=false THEN RAISE EXCEPTION 'New personnel must be active and unversioned' USING ERRCODE='22023';END IF;
  SELECT count(*) INTO v_count FROM public.tool_traceability_personnel_v2 WHERE workspace_id=p_workspace_id;
  IF v_count>=200 THEN RAISE EXCEPTION 'Personnel directory capacity reached' USING ERRCODE='54000';END IF;
  v_id:='tt-person-'||gen_random_uuid()::text;
  INSERT INTO public.tool_traceability_personnel_v2(workspace_id,id,name,role,team,active)
   VALUES(p_workspace_id,v_id,trim(p_name),p_person_role,trim(p_team),p_active) RETURNING * INTO v_row;
 ELSE
  IF p_person_id !~ '^(eng-[1-9][0-9]{0,4}|tt-person-[0-9a-f-]{36})$' OR p_expected_version IS NULL OR p_expected_version<1 THEN
   RAISE EXCEPTION 'Invalid personnel identity or version' USING ERRCODE='22023';END IF;
  UPDATE public.tool_traceability_personnel_v2 SET name=trim(p_name),role=p_person_role,team=trim(p_team),active=p_active,
   version=version+1,updated_at=clock_timestamp()
  WHERE workspace_id=p_workspace_id AND id=p_person_id AND version=p_expected_version RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Personnel changed, missing, or version conflict' USING ERRCODE='40001';END IF;
 END IF;
 INSERT INTO public.tool_traceability_activity(workspace_id,entity_type,entity_id,actor_user_id,event_type,detail)
 VALUES(p_workspace_id,'state',v_row.id,v_actor,'personnel_configured',jsonb_build_object('role',v_row.role,'active',v_row.active,'version',v_row.version));
 RETURN jsonb_build_object('id',v_row.id,'name',v_row.name,'role',v_row.role,'team',v_row.team,'active',v_row.active,'version',v_row.version);
END;$function$;

DO $personnel_postflight$
BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc
     WHERE oid='public.tool_traceability_personnel_manage_v2(uuid,text,text,text,text,boolean,bigint)'::regprocedure)
    IS DISTINCT FROM 'b88874970f716e30bb6ae3add17219b2' THEN
  RAISE EXCEPTION 'Tool Traceability personnel pre-03A function fingerprint mismatch';
 END IF;
END;
$personnel_postflight$;

COMMIT;
