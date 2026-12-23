DO $accept$
DECLARE w constant uuid:='00000000-0000-4000-8000-000000000001';
 u constant uuid:='11111111-1111-4111-8111-111111111111';
 multi constant uuid:='44444444-4444-4444-8444-444444444444';
 manual constant uuid:='22222222-2222-4222-8222-222222222222';
 v record; rev timestamptz;
BEGIN
 FOR v IN SELECT * FROM (VALUES ('toolbox-issues','e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,'Toolbox Issues'),
  ('aps-aims','991d8263-fc7d-49f0-9207-387edd51d299'::uuid,'APS AIMS'),
  ('employee-eval','d1593528-36a6-4644-82f9-58873d3c136b'::uuid,'Employee Evaluation'),
  ('charter-navigator','8219a2a9-be85-479e-af0c-e4a399495f58'::uuid,'Charter Navigator')) AS target(module_id,board_id,name)
 LOOP
  IF NOT EXISTS(SELECT 1 FROM private.crm_native_board_provision p JOIN public.work_board_members b USING(board_id,user_id)
    WHERE p.user_id=u AND p.module_id=v.module_id AND p.board_id=v.board_id AND b.role='viewer' AND b.updated_at=p.membership_updated_at)
  THEN RAISE EXCEPTION 'Missing canonical grant %',v.module_id; END IF;
 END LOOP;
 IF NOT EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=multi AND module_id='aps-aims')
 OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=multi AND module_id IN ('employee-eval','charter-navigator'))
 OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=manual AND module_id='aps-aims')
 OR NOT EXISTS(SELECT 1 FROM public.work_board_members WHERE user_id=manual AND board_id='991d8263-fc7d-49f0-9207-387edd51d299' AND role='owner')
 OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id='88888888-8888-4888-8888-888888888888')
 OR EXISTS(SELECT 1 FROM public.work_board_members WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99')
 THEN RAISE EXCEPTION 'Scoped/legacy/manual/disabled/MRH boundary changed'; END IF;
 UPDATE public.toolbox_issues_memberships SET enabled=false WHERE user_id=u AND workspace_id=w;
 UPDATE public.apsyntra_workspace_module_roles SET enabled=false WHERE user_id=u AND workspace_id=w AND module_id IN ('aps-aims','employee-eval');
 UPDATE public.apsyntra_charter_workspace_roles SET enabled=false WHERE user_id=u AND workspace_id=w;
 IF EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=u AND module_id IN ('toolbox-issues','aps-aims','employee-eval','charter-navigator'))
 THEN RAISE EXCEPTION 'Managed viewer retained after revoke'; END IF;
 UPDATE public.toolbox_issues_memberships SET enabled=true WHERE user_id=u AND workspace_id=w;
 UPDATE public.apsyntra_workspace_module_roles SET enabled=true WHERE user_id=u AND workspace_id=w AND module_id IN ('aps-aims','employee-eval');
 UPDATE public.apsyntra_charter_workspace_roles SET enabled=true WHERE user_id=u AND workspace_id=w;
 IF (SELECT count(*) FROM private.crm_native_board_provision WHERE user_id=u AND module_id IN ('toolbox-issues','aps-aims','employee-eval','charter-navigator'))<>4
 THEN RAISE EXCEPTION 'Restore failed'; END IF;
 SELECT updated_at INTO rev FROM public.work_board_members WHERE user_id=u AND board_id='e761b849-f144-4ad2-a418-af9e68b5cc58';
 PERFORM private.crm_native_board_sync(u,'toolbox-issues');
 IF (SELECT updated_at FROM public.work_board_members WHERE user_id=u AND board_id='e761b849-f144-4ad2-a418-af9e68b5cc58') IS DISTINCT FROM rev THEN RAISE EXCEPTION 'Idempotency failed'; END IF;
 UPDATE public.work_board_members SET role='editor',updated_at=updated_at+interval '1 second' WHERE user_id=u AND board_id='e761b849-f144-4ad2-a418-af9e68b5cc58';
 UPDATE public.toolbox_issues_memberships SET enabled=false WHERE user_id=u AND workspace_id=w;
 IF NOT EXISTS(SELECT 1 FROM public.work_board_members WHERE user_id=u AND board_id='e761b849-f144-4ad2-a418-af9e68b5cc58' AND role='editor')
 OR EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=u AND module_id='toolbox-issues')
 THEN RAISE EXCEPTION 'Manual independent grant lost'; END IF;
 UPDATE public.workspace_members SET active=false WHERE user_id=u AND workspace_id=w;
 IF EXISTS(SELECT 1 FROM private.crm_native_board_provision WHERE user_id=u AND module_id IN ('toolbox-issues','aps-aims','employee-eval','charter-navigator')) THEN RAISE EXCEPTION 'Workspace deactivate failed'; END IF;
 UPDATE public.workspace_members SET active=true WHERE user_id=u AND workspace_id=w;
 IF (SELECT count(*) FROM private.crm_native_board_provision WHERE user_id=u AND module_id IN ('toolbox-issues','aps-aims','employee-eval','charter-navigator'))<>3 THEN RAISE EXCEPTION 'Workspace reactivate failed'; END IF;
 RAISE NOTICE 'PASS four canonical grants/revocation/restoration, scoped precedence, legacy multiworkspace restriction, manual membership, idempotency, workspace lifecycle and untouched MRH';
END $accept$;
