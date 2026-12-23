-- Disposable Board fixture: add exact metadata columns and signed Storage
-- scope for the existing file-registration function, without production changes.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('apsyntra.fixture',true) IS DISTINCT FROM 'team-board-recovery-local'
 OR to_regclass('private.fixture_events') IS NULL OR to_regprocedure('public.wm_register_board_item_file(uuid,text,text,text,bigint)') IS NOT NULL
 THEN RAISE EXCEPTION 'Expected isolated file fixture'; END IF;
END $guard$;
ALTER TABLE public.work_board_item_files ALTER COLUMN id SET DEFAULT gen_random_uuid(),
 ADD COLUMN file_name text,ADD COLUMN mime_type text,ADD COLUMN size_bytes bigint,ADD COLUMN created_by uuid,ADD COLUMN created_at timestamptz DEFAULT now(),
 ADD UNIQUE(storage_path);
-- Production-equivalent Board/item scoped fixture storage helpers. The existing
-- restrictive group-recovery policies are preserved; only the earlier fixed
-- test-Board permissive policies are replaced in this disposable stack.
DROP POLICY team_group_fixture_upload ON storage.objects;
DROP POLICY team_group_fixture_read ON storage.objects;
CREATE FUNCTION public.team_board_attachment_fixture_allowed(p_name text,p_capability text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE bid uuid; iid uuid;
BEGIN
 IF split_part(p_name,'/',1) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 OR split_part(p_name,'/',2) !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN RETURN false; END IF;
 bid:=split_part(p_name,'/',1)::uuid;iid:=split_part(p_name,'/',2)::uuid;
 RETURN public.work_board_access(bid,p_capability) AND EXISTS(SELECT 1 FROM public.work_board_items WHERE id=iid AND board_id=bid);
END $$;
REVOKE ALL ON FUNCTION public.team_board_attachment_fixture_allowed(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.team_board_attachment_fixture_allowed(text,text) TO authenticated;
CREATE POLICY team_group_fixture_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK
 (bucket_id='work-board-files' AND owner_id=auth.uid()::text AND public.team_board_attachment_fixture_allowed(name,'edit'));
CREATE POLICY team_group_fixture_read ON storage.objects FOR SELECT TO authenticated USING
 (bucket_id='work-board-files' AND public.team_board_attachment_fixture_allowed(name,'view'));
CREATE POLICY team_group_fixture_delete ON storage.objects FOR DELETE TO authenticated USING
 (bucket_id='work-board-files' AND owner_id=auth.uid()::text AND public.team_board_attachment_fixture_allowed(name,'edit'));
COMMIT;
