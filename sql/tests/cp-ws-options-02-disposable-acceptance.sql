-- CP-WS-OPTIONS-02 disposable acceptance. Every line must be "ok"; a failure raises.
\set ON_ERROR_STOP 1
CREATE FUNCTION pg_temp.act(n int) RETURNS void LANGUAGE sql AS $$
 SELECT set_config('fx.actor','a0000000-0000-4000-8000-00000000000'||n,false), set_config('fx.sid','50000000-0000-4000-8000-00000000000'||n,false) $$;
CREATE FUNCTION pg_temp.ok(v boolean,label text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN IF v IS NOT TRUE THEN RAISE EXCEPTION 'FAIL %',label; END IF; RAISE NOTICE 'ok %',label; END $$;
CREATE FUNCTION pg_temp.deny(q text,code text,label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text:='none'; BEGIN BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN got:=SQLSTATE; END;
 IF got<>code THEN RAISE EXCEPTION 'FAIL % (%)',label,got; END IF; RAISE NOTICE 'ok %',label; END $$;
CREATE FUNCTION pg_temp.w(id text) RETURNS jsonb LANGUAGE sql AS $$ SELECT r FROM jsonb_array_elements(public.wm_ws_mgmt_directory()->'rows') r WHERE r->>'id'=id $$;
\set main '00000000-0000-4000-8000-000000000001'
\set team 'd0000000-0000-4000-8000-000000000001'
\set personal 'd0000000-0000-4000-8000-000000000002'
SELECT pg_temp.ok((SELECT privacy FROM private.ws01_workspace_policy WHERE workspace_id='d0000000-0000-4000-8000-000000000003')='closed','an older Open label is closed once');
SET ROLE authenticated;
SELECT pg_temp.act(4);
SELECT pg_temp.ok(pg_temp.w(:'team') IS NULL,'a closed workspace is hidden from others');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_enter(%L,%L)',:'team',:'main'),'42501','a closed workspace cannot be joined');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_update(%L,%L,%L)',:'team','X1','open'),'42501','a non-member cannot change it');
SELECT pg_temp.act(3);
SELECT pg_temp.ok((pg_temp.w(:'team')->>'canManage')::boolean AND (pg_temp.w(:'team')->>'lastOwner')::boolean AND NOT (pg_temp.w(:'main')->>'canManage')::boolean,'an owner manages only their workspace');
SELECT pg_temp.deny($$SELECT public.wm_ws_mgmt_create('Mine','open',gen_random_uuid())$$,'42501','adding stays with admins');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_leave(%L)',:'team'),'23514','the last owner cannot leave');
SELECT pg_temp.ok(public.wm_ws_mgmt_update(:'team','Team A','open')->>'name'='Team A','an owner renames and opens it');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_update(%L,%L,%L)',:'main','Mine','closed'),'42501','an owner cannot change the main workspace');
SELECT pg_temp.act(4);
SELECT pg_temp.ok((pg_temp.w(:'team')->>'canJoin')::boolean AND NOT (pg_temp.w(:'team')->>'isMember')::boolean,'an Open workspace is offered');
SELECT pg_temp.ok((public.wm_ws_mgmt_enter(:'team',:'main')->>'joined')::boolean,'and can be joined');
SELECT pg_temp.ok(public.current_workspace_id()=:'team'::uuid AND pg_temp.w(:'team')->>'relation'='member' AND NOT (pg_temp.w(:'team')->>'canManage')::boolean,'joining opens it as a member');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_delete(%L)',:'team'),'42501','a member cannot delete');
SELECT pg_temp.ok((public.wm_ws_mgmt_leave(:'team')->>'left')::boolean,'a member leaves');
SELECT pg_temp.ok(public.current_workspace_id()=:'main'::uuid,'and lands in the main workspace');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_leave(%L)',:'main'),'42501','nobody leaves the main workspace');
SELECT pg_temp.act(5);
SELECT pg_temp.ok(pg_temp.w(:'team') IS NULL,'someone outside the company does not see Open workspaces');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_enter(%L,%L)',:'team',:'personal'),'42501','nor join them');
RESET ROLE; INSERT INTO private.ws01_workspace_policy VALUES(:'personal','open','a0000000-0000-4000-8000-000000000005'); SET ROLE authenticated;
SELECT pg_temp.act(4);
SELECT pg_temp.ok(pg_temp.w(:'personal') IS NULL,'a personal workspace is never offered');
SELECT pg_temp.act(1);
SELECT pg_temp.ok((public.wm_ws_mgmt_leave(:'team')->>'left')::boolean,'a built-in administrator can leave');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*)=0 FROM private.ws_mgmt_leaving),'the leave marker is gone');
SELECT pg_temp.deny($$UPDATE public.workspace_members SET active=false WHERE user_id='a0000000-0000-4000-8000-000000000001' AND workspace_id='00000000-0000-4000-8000-000000000001'$$,'42501','their access still cannot be switched off');
SET ROLE authenticated;
SELECT pg_temp.act(3);
SELECT pg_temp.ok((pg_temp.w(:'team')->>'empty')::boolean,'an empty workspace is reported');
SELECT pg_temp.ok((public.wm_ws_mgmt_delete(:'team')->>'deleted')::boolean,'an owner deletes');
SELECT pg_temp.ok(jsonb_array_length(public.wm_ws_mgmt_trash()->'rows')=1 AND (public.wm_ws_mgmt_directory()->>'canTrash')::boolean,'and sees it in Trash');
SELECT pg_temp.act(4);
SELECT pg_temp.ok(jsonb_array_length(public.wm_ws_mgmt_trash()->'rows')=0,'others do not');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_restore(%L)',:'team'),'42501','nor restore it');
SELECT pg_temp.deny(format('SELECT public.wm_ws_mgmt_enter(%L,%L)',:'team',:'main'),'42501','a deleted Open workspace cannot be joined');
SELECT pg_temp.act(3);
SELECT pg_temp.ok((public.wm_ws_mgmt_restore(:'team')->>'actorIsMember')::boolean AND pg_temp.w(:'team')->>'relation'='owner','the owner undoes the delete');
RESET ROLE;
UPDATE private.ws01_member_roles SET relation='owner' WHERE workspace_id=:'team' AND user_id='a0000000-0000-4000-8000-000000000004';
UPDATE public.workspace_members SET active=true WHERE workspace_id=:'team' AND user_id='a0000000-0000-4000-8000-000000000004';
SET ROLE authenticated;
SELECT pg_temp.ok((public.wm_ws_mgmt_leave(:'team')->>'left')::boolean,'one of two owners leaves');
SELECT pg_temp.ok(public.wm_ws_mgmt_enter(:'team',:'main')->>'joined'='true','and rejoins');
SELECT pg_temp.ok(pg_temp.w(:'team')->>'relation'='member','as a member');
RESET ROLE;
SELECT pg_temp.ok(NOT has_function_privilege('anon','public.wm_ws_mgmt_leave(uuid)','execute') AND NOT has_function_privilege('authenticated','private.ws_mgmt_can_join(uuid,uuid)','execute'),'grants');
