-- Disposable extensions only. Uses the earlier effective-entry fixture and candidate.
CREATE TABLE public.apsyntra_charter_workspace_roles(workspace_id uuid,user_id uuid,role text,enabled boolean,PRIMARY KEY(workspace_id,user_id));
-- Replace the earlier disposable stub (its argument names differ).
DROP FUNCTION public.apsyntra_charter_current_role(uuid,uuid);
CREATE OR REPLACE FUNCTION public.apsyntra_charter_current_role(p_user_id uuid, p_workspace_id uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT CASE
 WHEN EXISTS(SELECT 1 FROM public.apsyntra_charter_workspace_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id)
 THEN (SELECT CASE WHEN s.enabled THEN s.role ELSE NULL END
   FROM public.apsyntra_charter_workspace_roles s
   WHERE s.workspace_id=p_workspace_id AND s.user_id=p_user_id)
 ELSE (SELECT CASE WHEN m.role IN ('admin','user') THEN m.role ELSE NULL END
   FROM public.module_role_assignments m WHERE m.user_id=p_user_id
     AND m.module_id='charter-navigator' AND m.enabled IS TRUE) END
 WHERE p_user_id IS NOT NULL AND p_workspace_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM public.workspace_members w
 JOIN public.profiles p ON p.id=w.user_id AND p.status='active'
 WHERE w.workspace_id=p_workspace_id AND w.user_id=p_user_id AND w.active IS TRUE);
$function$;
CREATE TABLE public.work_board_items(board_id uuid);
CREATE TABLE public.work_board_item_files(board_id uuid);
CREATE TABLE public.work_board_item_updates(board_id uuid);
INSERT INTO public.work_boards(id,workspace_id,name,status) VALUES
 ('e761b849-f144-4ad2-a418-af9e68b5cc58','00000000-0000-4000-8000-000000000001','Toolbox Issues','active'),
 ('991d8263-fc7d-49f0-9207-387edd51d299','00000000-0000-4000-8000-000000000001','APS AIMS','active'),
 ('d1593528-36a6-4644-82f9-58873d3c136b','00000000-0000-4000-8000-000000000001','Employee Evaluation','active'),
 ('8219a2a9-be85-479e-af0c-e4a399495f58','00000000-0000-4000-8000-000000000001','Charter Navigator','active'),
 ('617c4c0f-e343-4b3b-8456-50d47dcbaf99','00000000-0000-4000-8000-000000000001','Material Request Hub','active');
INSERT INTO public.work_board_items VALUES ('617c4c0f-e343-4b3b-8456-50d47dcbaf99');
-- Employee receives all four; scoped multiworkspace grant, manual member,
-- disabled source and inactive profile are deliberate negative cases.
INSERT INTO public.apsyntra_workspace_module_roles VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','aps-aims','Viewer',true),
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','employee-eval','employee',true),
 ('00000000-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444','aps-aims','Viewer',true),
 ('00000000-0000-4000-8000-000000000001','88888888-8888-4888-8888-888888888888','employee-eval','employee',true);
INSERT INTO public.apsyntra_charter_workspace_roles VALUES
 ('00000000-0000-4000-8000-000000000001','11111111-1111-4111-8111-111111111111','user',true),
 ('00000000-0000-4000-8000-000000000001','44444444-4444-4444-8444-444444444444','user',false);
INSERT INTO public.module_role_assignments VALUES
 ('44444444-4444-4444-8444-444444444444','employee-eval','employee',true),
 ('44444444-4444-4444-8444-444444444444','charter-navigator','user',true),
 ('22222222-2222-4222-8222-222222222222','aps-aims','Viewer',true);
INSERT INTO public.work_board_members(board_id,user_id,role) VALUES
 ('991d8263-fc7d-49f0-9207-387edd51d299','22222222-2222-4222-8222-222222222222','owner');
