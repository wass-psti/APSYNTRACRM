-- Disposable only: extend the proven 02D.3 fixture, never copy production rows.
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE TABLE public.work_board_groups(id uuid PRIMARY KEY,board_id uuid,title text);
CREATE TABLE public.work_board_columns(id uuid PRIMARY KEY,board_id uuid,name text,data_type text,
 column_key text,position integer,system_key text,visible boolean);
ALTER TABLE public.work_board_items ADD COLUMN id uuid,
 ADD COLUMN group_id uuid, ADD COLUMN title text, ADD COLUMN position integer,
 ADD COLUMN archived_at timestamptz, ADD COLUMN created_at timestamptz DEFAULT now(),
 ADD COLUMN updated_at timestamptz DEFAULT now(), ADD COLUMN notes text,
 ADD COLUMN created_by uuid;
DELETE FROM public.work_board_items WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99';
CREATE TABLE public.work_board_item_values(item_id uuid,column_id uuid,value jsonb,updated_at timestamptz DEFAULT now());
CREATE TABLE private.mrh_sourcing_sensitive_cells(board_id uuid,item_id uuid,workspace_id uuid,field_name text,value jsonb,revision bigint);
INSERT INTO public.work_board_groups VALUES
 ('21566a87-b287-4a61-b521-bb233956e09e','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Main group'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Other group');
INSERT INTO public.work_board_columns VALUES
 ('915dea1d-1020-4145-b92b-2d3e6c9e8d9d','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Quantity','number','quantity',1,NULL,true),
 ('df7cd0aa-b8cf-4270-bda3-74d8a77ee391','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Source Type','dropdown','custom:source',2,NULL,true),
 ('2e352c27-b36a-47bf-8bb3-915fa96145e8','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Material description','long_text','custom:description',3,NULL,true),
 ('a6058349-5c17-4bc3-be68-88602eb84e96','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Brand','text','custom:brand',4,NULL,true),
 ('8c2e21ac-4df8-47a3-8d61-ddfd6bbd8abf','617c4c0f-e343-4b3b-8456-50d47dcbaf99','RFQ Ref No','text','custom:rfq',5,NULL,true),
 ('0645d313-9384-4c1f-9931-4dfb4e7bba59','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Date required','date','custom:date',6,NULL,true),
 ('c48bc718-49a4-49c5-a813-76c0ad1dd276','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Leadtime in Weeks','number','custom:lead',7,NULL,true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Buying Price','number','custom:price',8,NULL,true),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','617c4c0f-e343-4b3b-8456-50d47dcbaf99','Brand','text','custom:lookalike',9,NULL,true);
INSERT INTO public.work_board_items(board_id,id,group_id,title,position,archived_at,notes,created_by) VALUES
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000001','21566a87-b287-4a61-b521-bb233956e09e','Part A',1,NULL,'SECRET_NOTE','22222222-2222-4222-8222-222222222222'),
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000002','21566a87-b287-4a61-b521-bb233956e09e','Part B',1,now(),NULL,NULL),
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','OTHER_GROUP_SECRET',2,NULL,NULL,NULL);
INSERT INTO public.work_board_item_values(item_id,column_id,value) VALUES
 ('11111111-0000-4000-8000-000000000001','915dea1d-1020-4145-b92b-2d3e6c9e8d9d','7'),
 ('11111111-0000-4000-8000-000000000001','df7cd0aa-b8cf-4270-bda3-74d8a77ee391','"Local"'),
 ('11111111-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','99999'),
 ('11111111-0000-4000-8000-000000000001','cccccccc-cccc-4ccc-8ccc-cccccccccccc','"LOOKALIKE_SECRET"'),
 ('11111111-0000-4000-8000-000000000001','a6058349-5c17-4bc3-be68-88602eb84e96','{"secret":"OBJECT_SECRET"}'),
 ('11111111-0000-4000-8000-000000000002','a6058349-5c17-4bc3-be68-88602eb84e96','"Archived brand"');
INSERT INTO private.mrh_sourcing_sensitive_cells VALUES
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','11111111-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Buying Price','987654',1);
INSERT INTO public.material_request_hub_memberships VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','REQUESTOR',true,'active'),
 ('00000000-0000-4000-8000-000000000001','22222222-2222-4222-8222-222222222222','ADMIN',true,'active'),
 ('00000000-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444','REQUESTOR',true,'active'),
 ('00000000-0000-4000-8000-000000000001','88888888-8888-4888-8888-888888888888','REQUESTOR',true,'active');
INSERT INTO public.work_board_members(board_id,user_id,role) VALUES
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','22222222-2222-4222-8222-222222222222','owner');
INSERT INTO public.module_role_assignments VALUES
 ('11111111-1111-4111-8111-111111111111','material-request-hub','ADMIN',true);
-- Existing production function definitions, captured verbatim; no data.
CREATE OR REPLACE FUNCTION public.work_board_access(p_board_id uuid, p_required text DEFAULT 'view'::text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE caller uuid:=auth.uid(); member_role text; ws uuid; board_ws uuid; cap text;
BEGIN
 IF caller IS NULL THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles p
               WHERE p.id=caller AND p.status='active') THEN RETURN false; END IF;
 SELECT workspace_id INTO board_ws FROM public.work_boards WHERE id=p_board_id;
 IF board_ws IS NULL THEN RETURN false; END IF;
 ws:=public.current_workspace_id(caller);
 IF ws IS NULL OR ws<>board_ws THEN RETURN false; END IF;
 IF p_required IS NULL OR p_required NOT IN ('view','edit','manage') THEN RETURN false; END IF;
 cap:=public.apsyntra_crm_explicit_role(caller,ws);
 IF cap='viewer' AND p_required IN ('edit','manage') THEN RETURN false; END IF;
 IF cap IN ('employee','supervisor') AND p_required='manage' THEN RETURN false; END IF;
 IF public.is_platform_admin(caller) THEN RETURN true; END IF;
 SELECT role INTO member_role FROM public.work_board_members
  WHERE board_id=p_board_id AND user_id=caller;
 IF p_required='manage' THEN RETURN coalesce(member_role='owner',false); END IF;
 IF p_required='edit' THEN RETURN coalesce(member_role IN ('owner','editor'),false); END IF;
 RETURN coalesce(member_role IN ('owner','editor','viewer'),false);
END;
$function$;
CREATE OR REPLACE FUNCTION public.mrh_sourcing_board_viewer_read(p_board_id uuid, p_item_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_actor uuid:=auth.uid();
 v_workspace uuid;
 v_result jsonb;
begin
 if v_actor is null
    or p_board_id is distinct from '617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid
    or p_item_id is null then
   raise exception 'Material sourcing access denied' using errcode='42501';
 end if;
 select b.workspace_id into v_workspace
 from public.work_boards b
 join public.work_board_items i on i.board_id=b.id
 join public.work_board_groups g on g.id=i.group_id and g.board_id=b.id
 where b.id=p_board_id and b.name='Material Request Hub'
   and b.status='active' and i.id=p_item_id and i.archived_at is null
   and g.id='21566a87-b287-4a61-b521-bb233956e09e'::uuid
   and g.title='Main group';
 if v_workspace is null
    or not coalesce(public.work_board_access(p_board_id,'view'),false)
    or not exists (
      select 1 from public.workspace_members m
      where m.workspace_id=v_workspace and m.user_id=v_actor and m.active=true
    )
    or not exists (
      select 1 from public.profiles p where p.id=v_actor and p.status='active'
    ) then
   raise exception 'Material sourcing access denied' using errcode='42501';
 end if;
 select coalesce(jsonb_object_agg(s.field_name,jsonb_build_object(
   'value',s.value,'revision',s.revision
 )),'{}'::jsonb) into v_result
 from private.mrh_sourcing_sensitive_cells s
 where s.board_id=p_board_id and s.item_id=p_item_id and s.workspace_id=v_workspace;
 return v_result;
end;
$function$;
REVOKE ALL ON FUNCTION public.mrh_sourcing_board_viewer_read(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mrh_sourcing_board_viewer_read(uuid,uuid) TO authenticated;
