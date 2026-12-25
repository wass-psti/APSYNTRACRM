\set ON_ERROR_STOP on
CREATE TRIGGER wm_r143c_column_guard BEFORE UPDATE OR DELETE ON public.work_board_columns FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_column_guard_v1();
CREATE TRIGGER wm_r143c_child_guard BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_values FOR EACH ROW EXECUTE FUNCTION private.wm_r143c_child_guard_v1('item_id');
REVOKE ALL ON FUNCTION public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean),
 public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.wm_board_schema_mutate(uuid,timestamptz,text,uuid,text,text,jsonb,boolean,boolean),
 public.wm_set_board_cell_if_current(uuid,uuid,jsonb,jsonb) TO authenticated;
SELECT updated_at AS revision FROM public.work_boards WHERE id='30000000-0000-4000-8000-000000000001' \gset
SET request.jwt.claim.sub='20000000-0000-4000-8000-000000000001';
SET request.jwt.claim.session_id='70000000-0000-4000-8000-000000000001';
-- Prove the screenshot's two independent failures before installing the patch.
DO $$ BEGIN
 BEGIN
  PERFORM public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','["dd_local_1"]',NULL);
  RAISE EXCEPTION 'Expected legacy option failure';
 EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Select a valid option for Dropdown' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.wm_board_schema_mutate('30000000-0000-4000-8000-000000000001',
   (SELECT updated_at FROM public.work_boards WHERE id='30000000-0000-4000-8000-000000000001'),
   'update','80000000-0000-4000-8000-000000000001','Dropdown','dropdown',
   '{"options":[{"id":"dd_local_0","label":"Option 1"},{"id":"dd_local_1","label":"Option 2"},{"id":"new_label","label":"test 1"}]}',true,false);
  RAISE EXCEPTION 'Expected recovery guard failure';
 EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
 END;
END $$;
\ir ../candidates/cp-board-dropdown-legacy-recovery.sql
SET ROLE authenticated;
SELECT public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','["dd_local_1"]',NULL);
RESET ROLE;
SELECT updated_at AS revision FROM public.work_boards WHERE id='30000000-0000-4000-8000-000000000001' \gset
SET ROLE authenticated;
SELECT public.wm_board_schema_mutate('30000000-0000-4000-8000-000000000001',:'revision',
 'update','80000000-0000-4000-8000-000000000001','Dropdown','dropdown',
 '{"options":[{"id":"dd_local_0","label":"Option 1"},{"id":"dd_local_1","label":"Option 2"},{"id":"new_label","label":"test 1"},{"id":"new_label_2","label":"test 2"}]}',true,false) AS receipt \gset
SELECT (:'receipt'::jsonb->>'column_id'='80000000-0000-4000-8000-000000000001' AND :'receipt'::jsonb->>'action'='update') AS receipt_ok \gset
\if :receipt_ok
\else
 \quit 1
\endif
SELECT public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','["dd_local_1","new_label"]','["dd_local_1"]');
RESET ROLE;
DO $$
DECLARE bid uuid:='30000000-0000-4000-8000-000000000001'; cid uuid:='80000000-0000-4000-8000-000000000001'; rev timestamptz; cfg jsonb;
BEGIN
 SELECT updated_at INTO rev FROM public.work_boards WHERE id=bid;
 SELECT config INTO cfg FROM public.work_board_columns WHERE id=cid;
 IF jsonb_array_length(cfg->'options')<>4 OR (SELECT value FROM public.work_board_item_values WHERE item_id='40000000-0000-4000-8000-000000000001' AND column_id=cid)<>'["dd_local_1","new_label"]'::jsonb
 OR (SELECT value FROM public.work_board_item_values WHERE item_id='40000000-0000-4000-8000-000000000003' AND column_id=cid)<>'["Option 1"]'::jsonb
 OR (SELECT count(*) FROM private.wm_r143_group_recovery_v2 WHERE board_id=bid)<>1
 OR (SELECT count(*) FROM public.work_board_events WHERE board_id=bid AND event_type='column.updated' AND entity_id=cid::text)<>1
 OR (SELECT count(*) FROM public.work_board_events WHERE board_id=bid AND event_type='item.cell_updated' AND payload->>'column_id'=cid::text)<>2 THEN
  RAISE EXCEPTION 'Persistence or recovery integrity failed';
 END IF;
 BEGIN
  PERFORM public.wm_board_schema_mutate(bid,rev,'update',cid,'Dropdown','dropdown',jsonb_set(cfg,'{options}',(cfg->'options')-0),true,false);
  RAISE EXCEPTION 'Removal unexpectedly permitted';
 EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
 END;
 BEGIN
  PERFORM public.wm_board_schema_mutate(bid,rev,'update',cid,'Dropdown','dropdown',jsonb_set(cfg,'{limit_one}','true'),true,false);
  RAISE EXCEPTION 'Limit change unexpectedly permitted';
 EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
 END;
 BEGIN
  PERFORM public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000003',cid,'["new_label"]','["Option 1"]');
  RAISE EXCEPTION 'Recovered item unexpectedly changed';
 EXCEPTION WHEN SQLSTATE '55000' THEN NULL;
 END;
 BEGIN
  PERFORM public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000001',cid,'["new_label"]','["dd_local_1"]');
  RAISE EXCEPTION 'Stale write unexpectedly succeeded';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
 END;
END $$;
SET request.jwt.claim.sub='20000000-0000-4000-8000-000000000003';
SET request.jwt.claim.session_id='70000000-0000-4000-8000-000000000003';
SET ROLE authenticated;
DO $$ BEGIN
 BEGIN
  PERFORM public.wm_set_board_cell_if_current('40000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','["new_label"]','["dd_local_1","new_label"]');
  RAISE EXCEPTION 'Viewer write unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
 BEGIN
  PERFORM public.wm_board_schema_mutate('30000000-0000-4000-8000-000000000001',now(),'update','80000000-0000-4000-8000-000000000001','Dropdown','dropdown','{}',true,false);
  RAISE EXCEPTION 'Viewer schema edit unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
RESET ROLE;
SELECT 'BOARD_DROPDOWN_LEGACY_RECOVERY_PASS' AS result;
