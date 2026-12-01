-- Run after CP-LRM-01 and CP-LRM-02 on an isolated database.
BEGIN;
DO $test$
DECLARE def text;
BEGIN
 IF has_function_privilege('anon','public.timetracker_lrm_submit_for(uuid,uuid,uuid,text,date,date,text)','EXECUTE')
 OR NOT has_function_privilege('authenticated','public.timetracker_lrm_submit_for(uuid,uuid,uuid,text,date,date,text)','EXECUTE') THEN
  RAISE EXCEPTION 'Delegated filing grants incorrect';
 END IF;
 SELECT pg_get_functiondef('public.timetracker_lrm_submit_for(uuid,uuid,uuid,text,date,date,text)'::regprocedure) INTO def;
 IF position('v_role<>''System Admin''' IN def)=0 OR position('private.tt_lrm_is_employee(p_workspace,v_user)' IN def)=0
 OR position('h.actor_id=v_actor' IN def)=0 OR position('v_actor,v_actor_name,''Pending''' IN def)=0
 OR position('p_workspace::text||'':lrm:''||v_user::text' IN def)=0 THEN
  RAISE EXCEPTION 'Delegated filing authorization or audit contract missing';
 END IF;
 BEGIN
  PERFORM public.timetracker_lrm_submit_for(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),'vacation','2026-12-01','2026-12-01','fixture');
  RAISE EXCEPTION 'Unsigned delegated filing unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $test$;
ROLLBACK;
