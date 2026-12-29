-- Disposable BIMP fixture only. Extend existing fixture shapes to run actual creation and folder functions.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF; END $$;
ALTER TABLE public.work_boards ALTER COLUMN id SET DEFAULT gen_random_uuid();
ALTER TABLE public.work_boards ADD COLUMN created_by uuid, ADD COLUMN archived_at timestamptz, ADD COLUMN trashed_at timestamptz;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
INSERT INTO public.workspaces SELECT DISTINCT workspace_id FROM public.workspace_members;
CREATE FUNCTION private.apsyntra_app_order_member(p_workspace_id uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR public.current_workspace_id(auth.uid()) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Workspace access denied' USING ERRCODE='42501';
 END IF;
 RETURN auth.uid();
END $$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT CASE WHEN private.wm_board_config_session_active() THEN auth.uid() END $$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT platform_role='admin_general_manager' FROM public.profiles WHERE id=auth.uid()),false) $$;

-- The following configured Board function is copied from the registered production baseline;
-- its current live body was independently compared during read-only review.
CREATE OR REPLACE FUNCTION "public"."wm_create_board_configured"("p_name" "text", "p_description" "text" DEFAULT ''::"text", "p_columns" "jsonb" DEFAULT '[]'::"jsonb") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare caller uuid:=auth.uid(); ws uuid; bid uuid; col jsonb; nm text; dtype text; cfg jsonb; pos integer:=0; key text;
begin
  if caller is null then raise exception 'Authentication required' using errcode='42501'; end if;
  ws:=public.current_workspace_id(caller); if ws is null then raise exception 'Workspace membership required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_name,''))) not between 1 and 120 then raise exception 'Board name must contain 1-120 characters'; end if;
  if p_columns is null then p_columns:='[]'::jsonb; end if;
  if jsonb_typeof(p_columns)<>'array' then raise exception 'Starting columns must be an array'; end if;
  if jsonb_array_length(p_columns)>30 then raise exception 'A board can contain at most 30 columns'; end if;

  insert into public.work_boards(workspace_id,name,description,created_by,updated_by)
  values(ws,btrim(p_name),left(coalesce(p_description,''),1200),caller,caller) returning id into bid;
  insert into public.work_board_members(board_id,user_id,role,added_by) values(bid,caller,'owner',caller);
  insert into public.work_board_groups(board_id,title,position) values(bid,'Main group',0);

  for col in select value from jsonb_array_elements(p_columns) loop
    nm:=btrim(coalesce(col->>'name',''));
    dtype:=btrim(coalesce(col->>'data_type',''));
    if char_length(nm) not between 1 and 80 then raise exception 'Column name must contain 1-80 characters'; end if;
    if exists(select 1 from public.work_board_columns where board_id=bid and lower(name)=lower(nm)) then raise exception 'Starting column names must be unique'; end if;
    cfg:=public.work_board_normalize_column_config(dtype,coalesce(col->'config','{}'::jsonb));
    key:='col_'||replace(gen_random_uuid()::text,'-','');
    insert into public.work_board_columns(board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by)
    values(bid,key,nm,dtype,null,pos,true,false,cfg,caller,caller);
    pos:=pos+1;
  end loop;

  perform public.work_board_log(bid,'board.created','Board created','board',bid::text,jsonb_build_object('name',btrim(p_name),'starting_columns',pos));
  return bid;
end $$;
