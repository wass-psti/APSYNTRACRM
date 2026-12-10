-- Disposable collaboration tests: no production data or roles are changed.
BEGIN;
UPDATE project_leads.users SET "roleId"=(SELECT id FROM project_leads.roles WHERE key='sales_estimator') WHERE id='20000000-0000-4000-8000-000000000002';
SET LOCAL ROLE authenticated;
SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',true),set_config('fixture.session','active',true);
DO $pl$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001'; k uuid:='60000000-0000-4000-8000-000000000001'; other uuid:='60000000-0000-4000-8000-000000000002';
 a uuid:='20000000-0000-4000-8000-000000000001'; e uuid:='20000000-0000-4000-8000-000000000003';
 p uuid; reply uuid; t uuid; child uuid; result jsonb; row_data jsonb; i integer;
BEGIN
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000001',true);
 result:=public.project_leads_collaboration_write_v1(w,k,'post',NULL,NULL,jsonb_build_object('body','Café project pending','mentionIds',jsonb_build_array(e)));
 p:=(result->>'recordId')::uuid;
 result:=public.project_leads_collaboration_write_v1(w,k,'edit',p,1,jsonb_build_object('body','Café project blocked'));
 PERFORM public.project_leads_collaboration_write_v1(w,k,'pin',p,2,'{"pinned":true}');
 BEGIN PERFORM public.project_leads_collaboration_write_v1(w,k,'edit',p,1,'{"body":"stale"}'); RAISE EXCEPTION 'Stale edit accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM set_config('fixture.uid','30000000-0000-4000-8000-000000000003',true);
 result:=public.project_leads_collaboration_v1(w,k,'notifications');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'type'='mention' AND x->>'entityId'=p::text) THEN RAISE EXCEPTION 'Mention not persisted'; END IF;
 SELECT x INTO row_data FROM jsonb_array_elements(result->'items') x WHERE x->>'type'='mention' AND x->>'entityId'=p::text LIMIT 1;
 PERFORM public.project_leads_collaboration_write_v1(w,k,'notification_read',(row_data->>'id')::uuid,NULL,'{"read":true}');
 result:=public.project_leads_collaboration_write_v1(w,k,'post',NULL,NULL,jsonb_build_object('body','Reply needle','parentPostId',p));reply:=(result->>'recordId')::uuid;
 BEGIN PERFORM public.project_leads_collaboration_write_v1(w,k,'edit',p,3,'{"body":"Other author"}'); RAISE EXCEPTION 'Other author edited'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.project_leads_collaboration_write_v1(w,k,'reaction',p,NULL,'{"emoji":"like","active":true}');
 PERFORM public.project_leads_collaboration_write_v1(w,k,'reaction',p,NULL,'{"emoji":"like","active":true}');
 result:=public.project_leads_collaboration_v1(w,k,'activity','needle');
 IF jsonb_array_length(result->'items')<>2
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'=p::text AND jsonb_array_length(x->'reactions')=1 AND jsonb_array_length(x->'mentions')=1)
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'=reply::text AND x->>'parentPostId'=p::text) THEN RAISE EXCEPTION 'Thread, ancestor search or reaction projection: %',result; END IF;
 PERFORM public.project_leads_collaboration_write_v1(w,k,'reaction',p,NULL,'{"emoji":"like","active":false}');
 result:=public.project_leads_collaboration_write_v1(w,k,'convert',p,NULL,'{}');t:=(result->>'recordId')::uuid;
 BEGIN PERFORM public.project_leads_collaboration_write_v1(w,k,'convert',p,NULL,'{}'); RAISE EXCEPTION 'Duplicate conversion accepted'; EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.project_leads_collaboration_write_v1(w,k,'task_update',t,1,jsonb_build_object('title','Scheduled converted task','status','IN_PROGRESS','assignedToId',a,'startDate','2026-12-11','dueDate','2026-12-14'));
 result:=public.project_leads_collaboration_write_v1(w,k,'task_create',NULL,NULL,jsonb_build_object('title','Child task','status','OPEN','parentTaskId',t));child:=(result->>'recordId')::uuid;
 BEGIN PERFORM public.project_leads_collaboration_write_v1(w,k,'task_update',t,2,jsonb_build_object('title','Cycle','status','OPEN','dependsOnTaskId',child)); RAISE EXCEPTION 'Cycle accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN PERFORM public.project_leads_collaboration_write_v1(w,other,'task_create',NULL,NULL,jsonb_build_object('title','Cross lead','status','OPEN','parentTaskId',t)); RAISE EXCEPTION 'Cross lead relationship accepted'; EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 result:=public.project_leads_progress_v1(w,k,'timeline');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'='task-'||t::text AND x->>'end'='2026-12-14T00:00:00.000Z') THEN RAISE EXCEPTION 'Timeline integration'; END IF;
 result:=public.project_leads_progress_v1(w,k,'checklist');
 IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'=t::text AND x->>'status'='IN_PROGRESS') THEN RAISE EXCEPTION 'Checklist integration'; END IF;
 FOR i IN 1..4 LOOP
  PERFORM set_config('fixture.uid','30000000-0000-4000-8000-'||lpad(i::text,12,'0'),true);
  result:=public.project_leads_collaboration_v1(w,k,'activity','café');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'=p::text AND x->>'pinned'='true') THEN RAISE EXCEPTION 'Role activity projection'; END IF;
  IF i<4 THEN
   result:=public.project_leads_collaboration_v1(w,k,'tasks');
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(result->'items') x WHERE x->>'id'=t::text AND x->>'sourcePostId'=p::text) THEN RAISE EXCEPTION 'Task source not retained'; END IF;
  ELSE
   BEGIN PERFORM public.project_leads_collaboration_v1(w,k,'tasks'); RAISE EXCEPTION 'Viewer task access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
   BEGIN PERFORM public.project_leads_collaboration_write_v1(w,k,'post',NULL,NULL,'{"body":"viewer"}'); RAISE EXCEPTION 'Viewer write accepted'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  END IF;
 END LOOP;
END $pl$;
RESET ROLE;
ROLLBACK;
SELECT 'PROJECT_LEADS_ACT_02_CONTRACT_PASS';
