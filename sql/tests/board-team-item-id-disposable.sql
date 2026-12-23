-- Dedicated disposable fixture extension; never run against a populated project.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('apsyntra.fixture',true) IS DISTINCT FROM 'team-board-recovery-local' OR
    to_regclass('private.fixture_events') IS NULL OR to_regclass('private.wm_item_id_counter') IS NOT NULL THEN
  RAISE EXCEPTION 'Expected isolated recovery fixture';
 END IF;
END $guard$;
ALTER TABLE public.work_boards ADD COLUMN description text DEFAULT '';
ALTER TABLE public.work_board_columns ADD COLUMN name text NOT NULL DEFAULT 'Fixture number',
 ADD COLUMN data_type text NOT NULL DEFAULT 'number', ADD COLUMN system_key text,
 ADD COLUMN required boolean NOT NULL DEFAULT false, ADD COLUMN column_key text NOT NULL DEFAULT 'custom:fixture',
 ADD COLUMN config jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN updated_by uuid, ADD COLUMN updated_at timestamptz DEFAULT clock_timestamp();
ALTER TABLE public.work_board_items ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp(), ADD COLUMN created_by uuid;
ALTER TABLE public.work_board_item_values ADD COLUMN value jsonb, ADD COLUMN updated_by uuid, ADD COLUMN updated_at timestamptz DEFAULT clock_timestamp(), ADD PRIMARY KEY(item_id,column_id);
ALTER TABLE public.work_board_item_updates ADD COLUMN body text;
-- Model the known subitem dependency with its exact catalog relation name.
-- The recovery guard must continue rejecting unreviewed foreign keys.
CREATE TABLE private.wm_board_subitems_v1 (id uuid PRIMARY KEY,parent_id uuid NOT NULL REFERENCES public.work_board_items,title text NOT NULL);
REVOKE ALL ON private.wm_board_subitems_v1 FROM PUBLIC,anon,authenticated;
-- Preserve the fixture's authorization while excluding native/protected boards.
CREATE OR REPLACE FUNCTION private.wm_r142_ordinary_board_v1(bid uuid,capability text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id
 WHERE m.board_id=bid AND m.user_id=auth.uid() AND b.status='active'
 AND b.workspace_id=public.current_workspace_id(auth.uid())
 AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
 AND lower(b.name) NOT IN ('timetracker attendance','apsyntra qa')
 AND (capability='view' OR (capability='edit' AND m.role IN ('owner','editor')) OR (capability='manage' AND m.role='owner')))
$$;
-- Model the existing signed schema RPC for create; the Item ID candidate itself
-- runs verbatim, not a mock. Full production schema replay is a separate gate.
CREATE FUNCTION public.wm_board_schema_mutate(p_board_id uuid,p_expected_updated_at timestamptz,p_action text,p_column_id uuid,p_name text,p_data_type text,p_config jsonb,p_visible boolean,p_required boolean) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE cid uuid:=gen_random_uuid();
 BEGIN
  IF private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR p_action<>'create' OR p_data_type<>'number' THEN RAISE EXCEPTION 'Denied' USING ERRCODE='42501'; END IF;
  INSERT INTO public.work_board_columns(id,board_id,name,data_type,column_key,config) VALUES(cid,p_board_id,p_name,p_data_type,'custom:'||cid::text,p_config);
  RETURN jsonb_build_object('column_id',cid);
 END; $$;
REVOKE ALL ON FUNCTION public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean) TO authenticated;
-- Independent signed evidence of related active rows, including actual cell values.
CREATE FUNCTION public.team_recovery_fixture_related(bid uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
 BEGIN
  IF private.wm_r142_ordinary_board_v1(bid,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'No view' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object(
   'values',(SELECT coalesce(jsonb_agg(to_jsonb(v) ORDER BY v.item_id,v.column_id),'[]') FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)),
   'updates',(SELECT coalesce(jsonb_agg(to_jsonb(u) ORDER BY u.item_id,u.body),'[]') FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)),
   'subitems',(SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.id),'[]') FROM private.wm_board_subitems_v1 s JOIN public.work_board_items i ON i.id=s.parent_id WHERE i.board_id=bid AND NOT private.wm_r143c_hidden_v1(i.group_id)));
 END; $$;
REVOKE ALL ON FUNCTION public.team_recovery_fixture_related(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.team_recovery_fixture_related(uuid) TO authenticated;
COMMIT;
