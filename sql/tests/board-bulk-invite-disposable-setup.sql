-- Disposable fixtures only. Real installed Board access/list and administration guard
-- definitions are retained below; external identity/session dependencies use test claims.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA auth TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text NOT NULL,platform_role text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean NOT NULL,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid NOT NULL,name text NOT NULL,description text DEFAULT '',status text DEFAULT 'active',archived_at timestamptz,trashed_at timestamptz,updated_at timestamptz DEFAULT now(),created_at timestamptz DEFAULT now());
CREATE TABLE public.work_board_members(board_id uuid,user_id uuid,role text NOT NULL CHECK(role IN('owner','editor','viewer')),added_by uuid,updated_at timestamptz DEFAULT now(),PRIMARY KEY(board_id,user_id));
CREATE TABLE public.work_board_items(board_id uuid,group_id uuid,archived_at timestamptz);
CREATE TABLE private.wm_r143_group_recovery_v2(board_id uuid,group_id uuid);
CREATE TABLE private.tt_employee_departments(workspace_id uuid,user_id uuid,department text,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE public.apsyntra_role_bootstrap_identities(user_id uuid PRIMARY KEY);
CREATE TABLE public.apsyntra_role_change_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),workspace_id uuid NOT NULL,proposed_by uuid NOT NULL,operation text NOT NULL,payload jsonb NOT NULL,status text NOT NULL);
CREATE TABLE public.apsyntra_role_change_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,change_id uuid NOT NULL REFERENCES public.apsyntra_role_change_requests(id),workspace_id uuid NOT NULL,actor_id uuid NOT NULL,event text NOT NULL,detail jsonb NOT NULL);
CREATE FUNCTION public.apsyntra_role_audit_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.apsyntra_role_change_audit(change_id,workspace_id,actor_id,event,detail)
 VALUES(NEW.id,NEW.workspace_id,NEW.proposed_by,'proposed',jsonb_build_object('operation',NEW.operation,'state',NEW.status));
 RETURN NEW;
END;$$;
CREATE TRIGGER apsyntra_role_request_audit AFTER INSERT ON public.apsyntra_role_change_requests FOR EACH ROW EXECUTE FUNCTION public.apsyntra_role_audit_insert();
CREATE FUNCTION public.current_workspace_id(p_user_id uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$SELECT nullif(current_setting('app.workspace_id',true),'')::uuid WHERE p_user_id=auth.uid()$$;
CREATE FUNCTION private.ws01_signed_actor_session() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.session_id',true),'')::uuid$$;
CREATE FUNCTION public.is_platform_admin(p_user_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_user_id AND p.platform_role='admin')$$;
CREATE FUNCTION public.apsyntra_crm_explicit_role(p_user_id uuid,p_workspace_id uuid) RETURNS text LANGUAGE sql STABLE AS $$SELECT p.platform_role FROM public.profiles p WHERE p.id=p_user_id$$;
CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean LANGUAGE sql STABLE AS $$SELECT public.is_platform_admin(auth.uid())$$;
CREATE OR REPLACE FUNCTION private.apsyntra_org_teams_actor(p_workspace_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE actor uuid := auth.uid();
BEGIN
 IF actor IS NULL OR private.ws01_signed_actor_session() IS NULL
   OR p_workspace_id IS NULL
   OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor)
   OR public.apsyntra_role_is_admin() IS DISTINCT FROM TRUE
 THEN RAISE EXCEPTION 'Existing signed CRM administrator scope required' USING ERRCODE='42501';
 END IF;
 RETURN actor;
END;
$function$
;
CREATE OR REPLACE FUNCTION private.wm_r143c_board_has_recovery_v1(p_board uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE board_id=p_board);
$function$
;
CREATE OR REPLACE FUNCTION private.wm_r143c_hidden_v1(p_group uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group);
$function$
;
CREATE OR REPLACE FUNCTION private.wm_r143c_base_list(p_status text DEFAULT 'active'::text)
 RETURNS TABLE(id uuid, name text, description text, status text, member_role text, item_count bigint, updated_at timestamp with time zone, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH caller AS MATERIALIZED (
    SELECT auth.uid() AS uid,
           public.current_workspace_id(auth.uid()) AS workspace_id,
           public.is_platform_admin(auth.uid()) AS platform_admin
  ), visible_boards AS MATERIALIZED (
    SELECT b.id,
           b.name,
           b.description,
           b.status,
           b.updated_at,
           b.created_at,
           CASE WHEN c.platform_admin THEN 'owner' ELSE m.role END AS member_role
    FROM caller c
    JOIN public.work_boards b
      ON b.workspace_id = c.workspace_id
    LEFT JOIN public.work_board_members m
      ON m.board_id = b.id AND m.user_id = c.uid
    WHERE b.status = coalesce(nullif(p_status, ''), 'active')
      AND (c.platform_admin OR m.user_id IS NOT NULL)
  ), item_counts AS MATERIALIZED (
    SELECT i.board_id, count(*) AS item_count
    FROM visible_boards b
    JOIN public.work_board_items i
      ON i.board_id = b.id
    WHERE i.archived_at IS NULL
    GROUP BY i.board_id
  )
  SELECT b.id,
         b.name,
         b.description,
         b.status,
         b.member_role,
         coalesce(ic.item_count, 0) AS item_count,
         b.updated_at,
         b.created_at
  FROM visible_boards b
  LEFT JOIN item_counts ic ON ic.board_id = b.id
  ORDER BY b.updated_at DESC, b.created_at DESC;
$function$
;
CREATE OR REPLACE FUNCTION public.apsyntra_role_require_scope(p_workspace_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid:=auth.uid();
BEGIN
 IF v_actor IS NULL
   OR NOT public.apsyntra_role_is_admin()
   OR p_workspace_id IS NULL
   OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(v_actor)
   OR NOT EXISTS (
      SELECT 1 FROM public.workspace_members m
      JOIN public.profiles p ON p.id=m.user_id
      WHERE m.workspace_id=p_workspace_id AND m.user_id=v_actor
        AND m.active IS TRUE AND p.status='active'
   )
 THEN RAISE EXCEPTION 'CRM administrator access denied for current workspace'
   USING ERRCODE='42501'; END IF;
END;
$function$
;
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
$function$
;
CREATE OR REPLACE FUNCTION public.wm_list_boards(p_status text DEFAULT 'active'::text)
 RETURNS TABLE(id uuid, name text, description text, status text, member_role text, item_count bigint, updated_at timestamp with time zone, created_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT b.id,b.name,b.description,b.status,b.member_role,CASE WHEN private.wm_r143c_board_has_recovery_v1(b.id) THEN (SELECT count(*) FROM public.work_board_items i WHERE i.board_id=b.id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id)) ELSE b.item_count END,b.updated_at,b.created_at FROM private.wm_r143c_base_list(p_status) b;
$function$
;
REVOKE ALL ON FUNCTION private.wm_r143c_base_list(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.apsyntra_org_teams_actor(uuid) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.fixture_user(n integer) RETURNS uuid LANGUAGE sql IMMUTABLE AS $$SELECT ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
INSERT INTO public.profiles SELECT fixture_user(n),CASE WHEN n=8 THEN 'disabled' ELSE 'active' END,CASE WHEN n IN(1,5) THEN 'admin' ELSE 'employee' END FROM generate_series(1,10) n;
INSERT INTO public.workspace_members SELECT fixture_user(100),fixture_user(n),n<>9 FROM generate_series(1,9) n;
INSERT INTO public.workspace_members VALUES(fixture_user(101),fixture_user(10),true);
INSERT INTO public.apsyntra_role_bootstrap_identities VALUES(fixture_user(5));
INSERT INTO public.work_boards(id,workspace_id,name) VALUES(fixture_user(200),fixture_user(100),'Nested ordinary board'),(fixture_user(201),fixture_user(101),'Foreign board');
INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(fixture_user(200),fixture_user(1),'owner',fixture_user(1)),(fixture_user(200),fixture_user(6),'editor',fixture_user(1));
INSERT INTO private.tt_employee_departments SELECT fixture_user(100),fixture_user(n),CASE WHEN n IN(1,2,5,6,8,9) THEN 'Finance' ELSE 'HR' END FROM generate_series(1,9) n WHERE n<>4;
INSERT INTO private.tt_employee_departments VALUES(fixture_user(101),fixture_user(10),'Finance');
