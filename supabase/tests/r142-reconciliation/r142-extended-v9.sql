-- Local-only extended R142 validation. No production use. All fixtures roll back.
BEGIN;
SET LOCAL statement_timeout='600s';
SET LOCAL lock_timeout='3s';
DO $test$
DECLARE
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 actor constant uuid:='10000000-0000-4000-8000-000000000001';
 hr uuid; sid uuid:=gen_random_uuid(); hsid uuid:=gen_random_uuid(); foreign_w uuid:=gen_random_uuid();
 b uuid:=gen_random_uuid(); d uuid:=gen_random_uuid(); pb uuid:=gen_random_uuid(); fb uuid:=gen_random_uuid();
 g uuid:=gen_random_uuid(); keep_g uuid:=gen_random_uuid(); dg uuid:=gen_random_uuid(); pg uuid:=gen_random_uuid(); fg uuid:=gen_random_uuid();
 i uuid:=gen_random_uuid(); pi uuid:=gen_random_uuid(); fi uuid:=gen_random_uuid();
 budget_g uuid:=gen_random_uuid(); items uuid[]; cols uuid[]; rev timestamptz; prev jsonb; after_state jsonb;
 n integer; cmd text; expected text; label text; reason text; r jsonb; tests integer:=0;
BEGIN
 SELECT id INTO STRICT hr FROM public.profiles WHERE lower(email)='melimbaga@watchdogautomation.com.ph' AND status='active';
 IF public.is_platform_admin(hr) IS DISTINCT FROM false THEN RAISE EXCEPTION 'Nonplatform fixture required'; END IF;
 INSERT INTO auth.sessions(id,user_id,created_at,updated_at,not_after) VALUES(sid,actor,now(),now(),now()+interval '1 day'),(hsid,hr,now(),now(),now()+interval '1 day');
 UPDATE private.ws01_lifecycle_flags SET selection_enabled=true WHERE id IS TRUE;
 INSERT INTO private.ws01_session_choices(session_id,actor_id,workspace_id) VALUES(sid,actor,w),(hsid,hr,w);
 INSERT INTO public.workspaces(id,name) VALUES(foreign_w,'Disposable R142 V9 foreign workspace');
 -- Give the local nonplatform fixture a CRM admin cap, not a platform-admin bypass.
 INSERT INTO public.apsyntra_crm_platform_roles(workspace_id,user_id,role,assigned_by) VALUES(w,hr,'admin',actor) ON CONFLICT(workspace_id,user_id) DO UPDATE SET role='admin';
 INSERT INTO public.work_boards(id,workspace_id,name,description,created_by,updated_by) VALUES
 (b,w,'Disposable V9 source','Synthetic ordinary board',actor,actor),(d,w,'Disposable V9 destination','Synthetic ordinary board',actor,actor),
 (pb,w,'Disposable V9 protected','[APSYNTRA:MODULE:V9-TEST]',actor,actor),(fb,foreign_w,'Disposable V9 foreign','Synthetic foreign workspace board',actor,actor);
 INSERT INTO public.work_board_members(board_id,user_id,role,added_by) VALUES(b,actor,'owner',actor),(b,hr,'owner',actor),(d,actor,'owner',actor),(pb,actor,'owner',actor),(fb,actor,'owner',actor) ON CONFLICT(board_id,user_id) DO UPDATE SET role=excluded.role;
 INSERT INTO public.work_board_groups(id,board_id,title,position,accent_color) VALUES(g,b,'Source',0,'#5b7cfa'),(keep_g,b,'Keep',1,'#5b7cfa'),(dg,d,'Destination',0,'#5b7cfa'),(pg,pb,'Protected',0,'#5b7cfa'),(fg,fb,'Foreign',0,'#5b7cfa'),(budget_g,b,'Budget',2,'#5b7cfa');
 INSERT INTO public.work_board_items(id,board_id,group_id,title,created_by,updated_by) VALUES(i,b,g,'Ordinary item',actor,actor),(pi,pb,pg,'Protected item',actor,actor),(fi,fb,fg,'Foreign item',actor,actor);
 IF private.wm_board_is_protected(pb) IS DISTINCT FROM true THEN RAISE EXCEPTION 'Protected board fixture not recognized'; END IF;
 SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.current_workspace_id(actor) IS DISTINCT FROM w OR public.work_board_access(b,'manage') IS DISTINCT FROM true OR public.work_board_access(fb,'view') IS DISTINCT FROM false THEN RAISE EXCEPTION 'Workspace fixture authority mismatch'; END IF;
 -- Test protected and foreign RPCs as a signed platform administrator; workspace boundary still applies.
 FOR label,cmd IN SELECT * FROM (VALUES
  ('protected_group_copy',format('SELECT public.wm_group_operation_v1(%L,%L,%L,%L,NULL)',pb,pg,rev,'items')),
  ('protected_update_read',format('SELECT public.wm_r142_item_updates_read_v1(%L,%L)',pb,pi)),
  ('protected_subitem_read',format('SELECT public.wm_board_subitems_read_v1(%L,%L)',pb,pi)),
  ('protected_appearance',format('SELECT public.wm_r142_group_appearance_v1(%L,%L,%L,%L,%L)',pb,pg,rev,'Denied','#000000')),
  ('foreign_group_copy',format('SELECT public.wm_group_operation_v1(%L,%L,%L,%L,NULL)',fb,fg,rev,'items')),
  ('foreign_transfer',format('SELECT public.wm_group_operation_v1(%L,%L,%L,%L,%L)',b,g,rev,'move',fb)),
  ('foreign_update_read',format('SELECT public.wm_r142_item_updates_read_v1(%L,%L)',fb,fi)),
  ('foreign_update_post',format('SELECT public.wm_r142_item_update_post_v1(%L,%L,%L)',fb,fi,'Denied')),
  ('foreign_subitem_read',format('SELECT public.wm_board_subitems_read_v1(%L,%L)',fb,fi)),
  ('foreign_subitem_create',format('SELECT public.wm_board_subitems_mutate_v1(%L,%L,%L,NULL,NULL,%L::jsonb)',fb,fi,'create','{"title":"Denied"}'))
 ) t(label,cmd) LOOP
  BEGIN EXECUTE cmd; RAISE EXCEPTION 'Expected 42501: %',label; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  tests:=tests+1; RAISE NOTICE 'V9 PASS %',label;
 END LOOP;
 EXECUTE 'RESET ROLE';
 -- Nonplatform source owner with no destination membership; then editor without manage authority.
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',hr,'role','authenticated','session_id',hsid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',hr::text,true);
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'manage') IS DISTINCT FROM true OR public.work_board_access(d,'manage') IS DISTINCT FROM false THEN RAISE EXCEPTION 'Nonmember transfer fixture mismatch'; END IF;
 r:=public.wm_group_destinations_v1(b,g);
 IF coalesce(r->'destinations' ? d::text,false) THEN RAISE EXCEPTION 'Unauthorized destination exposed'; END IF;
 BEGIN PERFORM public.wm_group_operation_v1(b,g,rev,'move',d); RAISE EXCEPTION 'Nonmember transfer accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 UPDATE public.work_board_members SET role='editor' WHERE board_id=b AND user_id=hr;
 EXECUTE 'SET LOCAL ROLE authenticated';
 IF public.work_board_access(b,'edit') IS DISTINCT FROM true OR public.work_board_access(b,'manage') IS DISTINCT FROM false THEN RAISE EXCEPTION 'Editor fixture mismatch'; END IF;
 BEGIN PERFORM public.wm_group_operation_v1(b,g,rev,'move',d); RAISE EXCEPTION 'Editor transfer accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 EXECUTE 'RESET ROLE';
 tests:=tests+2; RAISE NOTICE 'V9 PASS nonmember and editor transfer';
 PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid)::text,true);
 PERFORM set_config('request.jwt.claim.sub',actor::text,true);
 -- Synthetic fixture writes use postgres; exercise public RPC with authenticated role.
 INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,position,created_by,updated_by)
 SELECT gen_random_uuid(),b,'v9_'||x,'V9 column '||x,'text',x,actor,actor FROM generate_series(1,51) x;
 SELECT array_agg(id ORDER BY position) INTO cols FROM public.work_board_columns WHERE board_id=b;
 IF cardinality(cols)<>51 THEN RAISE EXCEPTION 'V9 column fixture mismatch'; END IF;
 FOR label IN SELECT unnest(ARRAY['archived_parent','attachment','ambiguous_reference']) LOOP
  IF label='archived_parent' THEN UPDATE public.work_board_items SET archived_at=clock_timestamp() WHERE id=i;
  ELSIF label='attachment' THEN INSERT INTO public.work_board_item_files(board_id,item_id,storage_path,file_name,mime_type,size_bytes,created_by) VALUES(b,i,b::text||'/'||i::text||'/fixture.txt','fixture.txt','text/plain',1,actor);
  ELSE
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(i,cols[1],to_jsonb('ordinary'::text),actor);
   INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by) VALUES(b,i,cols[1],'extended',actor);
  END IF;
  SELECT updated_at INTO STRICT rev FROM public.work_board_groups WHERE id=g;
  expected:=CASE WHEN label='ambiguous_reference' THEN '54000' ELSE '0A000' END;
  SELECT to_jsonb(x) INTO prev FROM public.work_board_groups x WHERE id=g;
  n:=(SELECT count(*) FROM public.work_board_groups WHERE board_id=b);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN
   PERFORM public.wm_group_operation_v1(b,g,rev,'items',NULL);
   RAISE EXCEPTION 'Unexpected acceptance: %',label;
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>expected THEN RAISE; END IF; END;
  EXECUTE 'RESET ROLE';
  SELECT to_jsonb(x) INTO after_state FROM public.work_board_groups x WHERE id=g;
  IF prev IS DISTINCT FROM after_state OR n<>(SELECT count(*) FROM public.work_board_groups WHERE board_id=b) THEN RAISE EXCEPTION 'Mutation after denial: %',label; END IF;
  IF label='archived_parent' THEN UPDATE public.work_board_items SET archived_at=NULL WHERE id=i;
  ELSIF label='attachment' THEN DELETE FROM public.work_board_item_files WHERE item_id=i;
  ELSE DELETE FROM public.work_board_import_extended_refs WHERE item_id=i; DELETE FROM public.work_board_item_values WHERE item_id=i; END IF;
  tests:=tests+1; RAISE NOTICE 'V9 PASS %',label;
 END LOOP;
 -- Populate 500 ordinary parent records once; independent resource fixtures are reset between cases.
 INSERT INTO public.work_board_items(id,board_id,group_id,title,position,created_by,updated_by)
 SELECT gen_random_uuid(),b,budget_g,'Budget parent '||x,x,actor,actor FROM generate_series(1,500) x;
 SELECT array_agg(id ORDER BY position) INTO items FROM public.work_board_items WHERE group_id=budget_g;
 IF cardinality(items)<>500 THEN RAISE EXCEPTION 'Budget parent fixture mismatch'; END IF;
 FOR label IN SELECT unnest(ARRAY['update_count','update_bytes','subitem_count','cell_count','cell_bytes','reference_bytes']) LOOP
  -- At each exact boundary, use the same production budget helper invoked by the group RPC.
  CASE label
  WHEN 'update_count' THEN
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) SELECT b,items[1],'x',actor FROM generate_series(1,2000);
  WHEN 'update_bytes' THEN
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) SELECT b,items[1],repeat('x',5000),actor FROM generate_series(1,1677);
   INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) VALUES(b,items[1],repeat('x',3608),actor);
  WHEN 'subitem_count' THEN
   INSERT INTO private.wm_board_subitems_v1(parent_id,title,created_by) SELECT items[((x-1)/200)+1],'Synthetic child '||x,actor FROM generate_series(1,2000) x;
  WHEN 'cell_count' THEN
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) SELECT a.id,c.id,to_jsonb('x'::text),actor FROM unnest(items) AS a(id) CROSS JOIN unnest(cols[1:50]) AS c(id);
  WHEN 'cell_bytes' THEN
   INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) SELECT items[((x-1)/50)+1],cols[((x-1)%50)+1],to_jsonb(repeat('x',1022)),actor FROM generate_series(1,16384) x;
  WHEN 'reference_bytes' THEN
   INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by) SELECT b,items[x],cols[1],repeat('x',131072),actor FROM generate_series(1,64) x;
  END CASE;
  reason:=private.wm_r142_group_limit_reason_v1(budget_g);
  IF reason IS NOT NULL THEN RAISE EXCEPTION 'Exact boundary unexpectedly rejected: %: %',label,reason; END IF;
  CASE label
  WHEN 'update_count' THEN INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) VALUES(b,items[1],'x',actor);
  WHEN 'update_bytes' THEN INSERT INTO public.work_board_item_updates(board_id,item_id,body,created_by) VALUES(b,items[1],'x',actor);
  WHEN 'subitem_count' THEN INSERT INTO private.wm_board_subitems_v1(parent_id,title,created_by) VALUES(items[11],'One over',actor);
  WHEN 'cell_count' THEN INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES(items[1],cols[51],to_jsonb('x'::text),actor);
  WHEN 'cell_bytes' THEN UPDATE public.work_board_item_values SET value=to_jsonb(repeat('x',1023)) WHERE item_id=items[1] AND column_id=cols[1];
  WHEN 'reference_bytes' THEN INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by) VALUES(b,items[65],cols[1],'x',actor);
  END CASE;
  expected:=CASE WHEN label LIKE 'update_%' THEN 'Group exceeds the text update budget (2,000 updates or 8 MiB)' WHEN label='subitem_count' THEN 'Group exceeds the candidate limit of 2,000 subitems' WHEN label LIKE 'cell_%' THEN 'Group exceeds the custom cell budget (25,000 values or 16 MiB)' ELSE 'Group exceeds the extended reference budget (8 MiB)' END;
  IF private.wm_r142_group_limit_reason_v1(budget_g) IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Incorrect over-limit reason: %',label; END IF;
  SELECT updated_at,to_jsonb(x) INTO STRICT rev,prev FROM public.work_board_groups x WHERE id=budget_g;
  n:=(SELECT count(*) FROM public.work_board_groups WHERE board_id=b);
  EXECUTE 'SET LOCAL ROLE authenticated';
  BEGIN PERFORM public.wm_group_operation_v1(b,budget_g,rev,'updates',NULL); RAISE EXCEPTION 'Over-budget duplicate accepted: %',label;
  EXCEPTION WHEN SQLSTATE '54000' THEN IF SQLERRM IS DISTINCT FROM expected THEN RAISE; END IF; END;
  EXECUTE 'RESET ROLE';
  SELECT to_jsonb(x) INTO after_state FROM public.work_board_groups x WHERE id=budget_g;
  IF prev IS DISTINCT FROM after_state OR n<>(SELECT count(*) FROM public.work_board_groups WHERE board_id=b) OR 500<>(SELECT count(*) FROM public.work_board_items WHERE group_id=budget_g) THEN RAISE EXCEPTION 'Budget rejection changed group state: %',label; END IF;
  DELETE FROM public.work_board_item_updates WHERE item_id=ANY(items);
  DELETE FROM private.wm_board_subitems_v1 WHERE parent_id=ANY(items);
  DELETE FROM public.work_board_import_extended_refs WHERE item_id=ANY(items);
  DELETE FROM public.work_board_item_values WHERE item_id=ANY(items);
  tests:=tests+1; RAISE NOTICE 'V9 PASS exact boundary and one over %',label;
 END LOOP;
 IF tests<>21 THEN RAISE EXCEPTION 'Unexpected test count %',tests; END IF;
 IF (SELECT count(*) FROM public.work_board_groups WHERE board_id=ANY(ARRAY[b,d,pb,fb]))<>6 OR NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=i AND board_id=b AND group_id=g) OR EXISTS(SELECT 1 FROM public.work_board_item_updates WHERE item_id=ANY(ARRAY[pi,fi])) OR EXISTS(SELECT 1 FROM private.wm_board_subitems_v1 WHERE parent_id=ANY(ARRAY[pi,fi])) THEN RAISE EXCEPTION 'Denied operation final state changed'; END IF;
END $test$;
ROLLBACK;
SELECT 'R142_EXTENDED_V9_PASS';
