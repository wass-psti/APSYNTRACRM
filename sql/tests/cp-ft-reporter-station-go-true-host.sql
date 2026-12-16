-- Isolated CP-FT-UI-06 host stubs needed by the actual CRM session gate.
-- Never apply outside the disposable Docker database.
CREATE TABLE public.work_boards(id uuid PRIMARY KEY, workspace_id uuid NOT NULL, name text NOT NULL, status text NOT NULL, archived_at timestamptz);
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
$$ SELECT COALESCE(NULLIF(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
CREATE FUNCTION public.current_workspace_id(p_actor uuid) RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT m.workspace_id FROM public.fueltrans_memberships m
   WHERE m.user_id=p_actor AND m.user_id=auth.uid() AND m.enabled AND m.status='active'
   ORDER BY m.workspace_id LIMIT 1 $$;
CREATE FUNCTION public.has_module_access(p_module text,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT p_module='fueltrans' AND public.current_workspace_id(p_actor) IS NOT NULL $$;
CREATE FUNCTION public.work_board_access(p_board uuid,p_action text) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT EXISTS(
 SELECT 1 FROM public.work_boards b JOIN public.fueltrans_memberships m ON m.workspace_id=b.workspace_id
 WHERE b.id=p_board AND m.user_id=auth.uid() AND m.enabled AND m.status='active'
   AND (p_action='view' OR (p_action='edit' AND m.role IN ('unioil','aramco','rephil','petron','call_center_specialist','admin')))
) $$;
