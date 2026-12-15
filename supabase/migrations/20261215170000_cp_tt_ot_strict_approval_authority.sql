-- CP-TT-OT-DEPT-APPROVAL-02: strict business approval, independent filing.
-- Production-shaped rollback rehearsal passed 2026-12-15 (1,764 matrix checks).
-- Release still requires CI and signed RPC/browser acceptance. Apply with the
-- prerequisite in a coordinated transaction; do not deploy the prerequisite alone.
-- Requires 20261215120000. No attendance or OT calculation changes.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';

DO $preflight$
BEGIN
 IF pg_catalog.to_regclass('private.tt_ot_approval_authority') IS NULL
 OR pg_catalog.to_regprocedure('private.tt_ot_can_decide(uuid,uuid,uuid)') IS NULL THEN
  RAISE EXCEPTION 'Apply and verify the department authority prerequisites first' USING ERRCODE='55000';
 END IF;
END;
$preflight$;

-- Resolve authority against immutable profile UUID grants, never platform roles.
CREATE OR REPLACE FUNCTION private.tt_ot_authority_is_approver(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM private.tt_ot_approval_authority a
  JOIN public.profiles p ON p.id=a.user_id AND p.status='active'
  JOIN public.workspace_members wm ON wm.user_id=a.user_id
   AND wm.workspace_id=a.workspace_id AND wm.active
  WHERE a.workspace_id=p_workspace AND a.user_id=p_user AND a.enabled
   AND private.tt_role_in_workspace(p_user,p_workspace) IS NOT NULL);
$$;

CREATE OR REPLACE FUNCTION private.tt_ot_authority_may_self_decide(p_user uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_authority_is_approver(p_user,p_workspace)
  AND EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_user
    AND a.enabled AND a.may_self_approve);
$$;

CREATE OR REPLACE FUNCTION private.tt_ot_can_decide(p_actor uuid,p_workspace uuid,p_owner uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT CASE
  WHEN NOT private.tt_ot_authority_is_approver(p_actor,p_workspace) THEN false
  WHEN p_owner IS NULL THEN true -- capability probe only; never a request target
  WHEN p_owner=p_actor THEN private.tt_ot_authority_may_self_decide(p_actor,p_workspace)
  ELSE EXISTS(
   SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor AND a.enabled
    AND (a.scope='all' OR (a.scope='department' AND EXISTS(
     SELECT 1 FROM private.tt_employee_departments d
     WHERE d.workspace_id=p_workspace AND d.user_id=p_owner
      AND pg_catalog.lower(pg_catalog.btrim(d.department))=
          pg_catalog.lower(pg_catalog.btrim(a.department))))))
 END;
$$;
COMMENT ON FUNCTION private.tt_ot_can_decide(uuid,uuid,uuid) IS
 'Strict roster-only approval. No bootstrap, platform, module-role or empty-roster bypass.';

-- OJT identities are not regular workspace profiles. In the absence of an
-- authoritative intern-to-department assignment, only all-scope approvers
-- may decide these requests; do not infer a department from shared login.
CREATE FUNCTION private.tt_ot_can_decide_ojt(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_authority_is_approver(p_actor,p_workspace)
  AND EXISTS(SELECT 1 FROM private.tt_ot_approval_authority a
   WHERE a.workspace_id=p_workspace AND a.user_id=p_actor AND a.enabled AND a.scope='all');
$$;

-- Existing OJT edit and delete RPCs both call this helper.
CREATE OR REPLACE FUNCTION private.tt_ojt_ot_manager(ws uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT private.tt_ot_can_decide_ojt(auth.uid(),ws);
$$;
REVOKE ALL ON FUNCTION private.tt_ojt_ot_manager(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Filing is independent. Technical admin rights are retained for submission.
CREATE FUNCTION private.tt_ot_can_file_on_behalf(p_actor uuid,p_workspace uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
 SELECT EXISTS(
  SELECT 1 FROM public.profiles p JOIN public.workspace_members wm ON wm.user_id=p.id
  WHERE p.id=p_actor AND p.status='active' AND wm.workspace_id=p_workspace AND wm.active
   AND private.tt_role_in_workspace(p_actor,p_workspace) IS NOT NULL)
 AND (COALESCE(private.tt_role_in_workspace(p_actor,p_workspace)
    IN ('System Admin','IT Administrator','HR'),false)
  OR COALESCE(public.is_platform_admin(p_actor),false)
  OR (p_actor=auth.uid() AND COALESCE(public.apsyntra_role_is_bootstrap(),false)));
$$;
REVOKE ALL ON FUNCTION private.tt_ot_can_decide_ojt(uuid,uuid),
 private.tt_ot_can_file_on_behalf(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- The previous PR seeded both HR personnel with self-approval disabled.
-- Correct only the two named all-scope seed grants, recording the change.
WITH changed AS (
 UPDATE private.tt_ot_approval_authority a SET may_self_approve=true,
  updated_at=pg_catalog.clock_timestamp(),changed_by=NULL
 FROM public.profiles p
 WHERE p.id=a.user_id AND a.enabled AND a.scope='all'
  AND a.note='CP-TT-OT-DEPT-APPROVAL-01 seed'
  AND NOT a.may_self_approve
  AND pg_catalog.regexp_replace(pg_catalog.lower(pg_catalog.translate(p.display_name,'ñÑ','nn')),
   '[^a-z0-9]+','','g') IN ('amaliapsenagan','maelizabethlcataytay')
 RETURNING a.*
)
INSERT INTO private.tt_ot_approval_authority_audit
 (workspace_id,actor_id,target_user_id,action,scope,department,may_self_approve,enabled,details)
SELECT workspace_id,NULL,user_id,'update',scope,department,may_self_approve,enabled,
 pg_catalog.jsonb_build_object('migration','20261215170000','reason','HR self-approval policy')
FROM changed;

-- Until a separate business-authority management policy is approved, do not
-- allow any application account to appoint itself or another OT approver.
-- Database-owner maintenance remains available with appropriate audit.
REVOKE EXECUTE ON FUNCTION public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)
 FROM PUBLIC,anon,authenticated,service_role;

-- Apply guarded, narrowly scoped patches to the previously installed RPCs.
-- Abort atomically if any expected anchor has drifted.
DO $patch$
DECLARE d text; target text; old text; replacement text; found integer;
 expected_count integer; pattern text; c text; pos integer; in_space boolean;
BEGIN
 FOR target,old,replacement IN VALUES
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  $o$v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_actor),false) OR private.tt_ot_authority_is_approver(v_actor,v_ws);$o$,
  $n$v_ot_approver:=private.tt_ot_can_decide(v_actor,v_ws,NULL);$n$),
 ('public.timetracker_ot_decide(uuid,uuid,text)',
  $o$IF v_owner=v_actor AND NOT v_bootstrap THEN$o$,
  $n$IF v_owner=v_actor AND NOT private.tt_ot_authority_may_self_decide(v_actor,v_ws) THEN$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$v_ot_approver:=v_bootstrap OR v_manual_admin OR v_hr OR COALESCE(public.is_platform_admin(v_user),false) OR private.tt_ot_authority_is_approver(v_user,v_ws);$o$,
  $n$v_ot_approver:=private.tt_ot_can_decide(v_user,v_ws,NULL);$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'bootstrapApprover',v_bootstrap,$o$,
  $n$'bootstrapApprover',false,$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'durationOtHrApprover',v_hr,$o$,
  $n$'durationOtHrApprover',(v_hr AND v_ot_approver),$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'manualOtManager',(v_manual_admin OR v_hr),$o$,
  $n$'manualOtManager',private.tt_ot_can_file_on_behalf(v_user,v_ws),$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$(v_manual_admin AND r.submission_source='manual_admin')$o$,
  $n$(private.tt_ot_can_file_on_behalf(v_user,v_ws) AND r.submission_source='manual_admin')$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$CASE WHEN v_bootstrap OR v_ot_approver THEN 'AUTHORIZED_WORKSPACE_TEAM'$o$,
  $n$CASE WHEN v_ot_approver OR private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN 'AUTHORIZED_WORKSPACE_TEAM'$n$),
 -- Do not match the multi-line WHERE clause: function formatting can drift.
 -- The legacy flag is used only for OT snapshot metadata/visibility/self flags.
 -- Row decisions remain governed by tt_ot_can_decide; filing has its own
 -- explicit visibility predicates below.
 ('public.timetracker_ot_snapshot(uuid)',
  $o$v_bootstrap:=COALESCE(public.apsyntra_role_is_bootstrap(),false);$o$,
  $n$v_bootstrap:=false;$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$OR (private.tt_ot_can_decide(v_user,v_ws,r.owner_id) AND r.submission_source='manual_admin')$o$,
  $n$OR (r.submission_source='manual_admin' AND (private.tt_ot_can_file_on_behalf(v_user,v_ws) OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$o$,
  $n$(wm.user_id IS NOT NULL AND (r.owner_id=v_user OR private.tt_ot_can_file_on_behalf(v_user,v_ws) OR private.tt_ot_can_decide(v_user,v_ws,r.owner_id)))$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'ojtInterns',CASE WHEN v_ot_approver THEN$o$,
  $n$'ojtInterns',CASE WHEN private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN$n$),
 ('public.timetracker_ot_snapshot(uuid)',
  $o$'ojtOvertime',CASE WHEN v_ot_approver THEN$o$,
  $n$'ojtOvertime',CASE WHEN v_ot_approver OR private.tt_ot_can_file_on_behalf(v_user,v_ws) THEN$n$),
 ('public.timetracker_ot_submit_manual_duration(uuid,uuid,date,integer,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('System Admin','HR'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ot_submit_manual_interval(uuid,uuid,date,time,time,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,v_ws)='System Admin',false) OR COALESCE(public.is_platform_admin(v_actor),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ot_submit_manual(uuid,uuid,date,time,time,text)',
  $o$public.module_role_for('time-tracker',v_actor) IS DISTINCT FROM 'System Admin'$o$,
  $n$NOT private.tt_ot_can_file_on_behalf(v_actor,v_ws)$n$),
 ('public.timetracker_ojt_file_ot_admin(uuid,uuid,date,integer,text)',
  $o$COALESCE(private.tt_role_in_workspace(v_actor,ws) IN ('HR','System Admin'),false)
  OR COALESCE(public.is_platform_admin(v_actor),false) OR COALESCE(public.apsyntra_role_is_bootstrap(),false)$o$,
  $n$private.tt_ot_can_file_on_behalf(v_actor,ws)$n$),
 ('public.timetracker_ojt_decide_ot(uuid,uuid,text,timestamptz,text)',
  $o$IF NOT (COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('HR','System Admin'),false)
 OR COALESCE(public.apsyntra_role_is_bootstrap(),false) OR COALESCE(public.is_platform_admin(auth.uid()),false))$o$,
  $n$IF NOT private.tt_ot_can_decide_ojt(auth.uid(),ws)$n$),
 ('private.tt_ojt_ot_rows(uuid,uuid,boolean)',
  $o$review AND r.status$o$,
  $n$review AND private.tt_ot_can_decide_ojt(auth.uid(),ws) AND r.status$n$),
 ('private.tt_ojt_ot_rows(uuid,uuid,boolean)',
  $o$'canEditRequest',review, 'canDeleteRequest',review$o$,
  $n$'canEditRequest',(review AND private.tt_ot_can_decide_ojt(auth.uid(),ws)), 'canDeleteRequest',(review AND private.tt_ot_can_decide_ojt(auth.uid(),ws))$n$),
 ('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 v_approver:=private.tt_ot_can_decide(v_actor,v_ws,v_owner);$n$),
 ('public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  $o$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)$o$,
  $n$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR private.tt_ot_authority_may_self_decide(v_actor,v_ws))$n$),
 ('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;
 v_approver:=private.tt_ot_can_decide(v_actor,v_ws,v_owner);$n$),
 ('public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  $o$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR v_bootstrap)$o$,
  $n$(v_req.status='Submitted' OR v_req.owner_id<>v_actor OR private.tt_ot_authority_may_self_decide(v_actor,v_ws))$n$),
 ('public.timetracker_ot_delete_request(uuid,uuid,text)',
  $o$IF v_actor IS NULL OR NOT (COALESCE(private.tt_role_in_workspace(v_actor,v_ws) IN ('HR','System Admin'),false)
   OR COALESCE(public.is_platform_admin(v_actor),false)
   OR COALESCE(public.apsyntra_role_is_bootstrap(),false)) THEN$o$,
  $n$IF NOT private.tt_ot_can_decide(v_actor,v_ws,NULL) THEN$n$),
 ('public.timetracker_ot_delete_request(uuid,uuid,text)',
  $o$IF NOT FOUND THEN RAISE EXCEPTION 'OT request unavailable' USING ERRCODE='42501'; END IF;$o$,
  $n$IF NOT FOUND OR NOT private.tt_ot_can_decide(v_actor,v_ws,v_owner) THEN
  RAISE EXCEPTION 'OT request unavailable or outside approval authority' USING ERRCODE='42501';
 END IF;$n$),
 ('public.timetracker_notifications(uuid)',
  $o$v_ot:=COALESCE(v_role IN ('HR','System Admin'),false) OR COALESCE(public.is_platform_admin(v_actor),false)
  OR COALESCE(public.apsyntra_role_is_bootstrap(),false);$o$,
  $n$v_ot:=private.tt_ot_can_decide(v_actor,v_ws,NULL);$n$),
 ('public.timetracker_notifications(uuid)',
  $o$AND r.status='Submitted' AND r.owner_id<>v_actor$o$,
  $n$AND r.status='Submitted' AND private.tt_ot_can_decide(v_actor,v_ws,r.owner_id)$n$),
 ('public.timetracker_notifications(uuid)',
  $o$WHERE r.workspace_id=v_ws AND r.board_id=p_board_id AND r.status='Submitted'$o$,
  $n$WHERE r.workspace_id=v_ws AND r.board_id=p_board_id AND r.status='Submitted'
    AND private.tt_ot_can_decide_ojt(v_actor,v_ws)$n$)
 LOOP
  -- Normalize both the source AND the SQL-editor-supplied anchor. If only
  -- whitespace differs, match the literal tokens exactly with a bounded
  -- whitespace-tolerant regex. Never ignore missing or ambiguous anchors.
  d:=pg_catalog.replace(pg_catalog.pg_get_functiondef(target::regprocedure),pg_catalog.chr(13),'');
  old:=pg_catalog.replace(old,pg_catalog.chr(13),'');
  replacement:=pg_catalog.replace(replacement,pg_catalog.chr(13),'');
  expected_count:=CASE
   WHEN old=$o$(v_manual_admin AND r.submission_source='manual_admin')$o$ THEN 3
   WHEN old=$o$review AND r.status$o$ THEN 2
   ELSE 1 END;
  found:=pg_catalog.cardinality(pg_catalog.string_to_array(d,old))-1;
  IF found=expected_count THEN
   EXECUTE pg_catalog.replace(d,old,replacement);
  ELSE
   pattern:=''; in_space:=false;
   FOR pos IN 1..pg_catalog.char_length(old) LOOP
    c:=pg_catalog.substr(old,pos,1);
    IF c ~ '[[:space:]]' THEN
     IF NOT in_space THEN pattern:=pattern||'[[:space:]]+'; END IF;
     in_space:=true;
    ELSE
     in_space:=false;
     IF pg_catalog.strpos(pg_catalog.chr(92)||'.^$|()[]{}*+?',c)>0 THEN
      pattern:=pattern||pg_catalog.chr(92);
     END IF;
     pattern:=pattern||c;
    END IF;
   END LOOP;
   SELECT count(*)::integer INTO found FROM pg_catalog.regexp_matches(d,pattern,'g');
   IF found<>expected_count THEN
    RAISE EXCEPTION 'Strict OT approval anchor drift in % (expected %, found %): %',
     target,expected_count,found,old USING ERRCODE='55000';
   END IF;
   EXECUTE pg_catalog.regexp_replace(d,pattern,
    pg_catalog.replace(replacement,pg_catalog.chr(92),pg_catalog.chr(92)||pg_catalog.chr(92)),'g');
  END IF;
 END LOOP;
END;
$patch$;

-- The original migration already places tt_ot_can_decide at each of the
-- three remaining decision RPCs. Ensure none was replaced by later migrations.
DO $postflight$
DECLARE f text;
BEGIN
 FOREACH f IN ARRAY ARRAY[
  'public.timetracker_ot_decide(uuid,uuid,text)',
  'public.timetracker_ot_decide_duration(uuid,uuid,text)',
  'public.timetracker_ot_decide_manual_duration(uuid,uuid,text)',
  'public.timetracker_ot_edit_decision(uuid,uuid,text,timestamptz,text)',
  'public.timetracker_ot_snapshot(uuid)',
  'public.timetracker_ot_edit_request(uuid,uuid,text,integer,text)',
  'public.timetracker_ot_delete_request(uuid,uuid,text)',
  'public.timetracker_ot_place_request(uuid,uuid,text,integer,time)',
  'public.timetracker_notifications(uuid)']
 LOOP
  IF pg_catalog.pg_get_functiondef(f::regprocedure) NOT LIKE '%tt_ot_can_decide%' THEN
   RAISE EXCEPTION 'Missing roster authorization in %',f USING ERRCODE='55000';
  END IF;
 END LOOP;
 IF pg_catalog.pg_get_functiondef('public.timetracker_ojt_edit_ot(uuid,uuid,text,integer,text)'::regprocedure)
     NOT LIKE '%tt_ojt_ot_manager%'
 OR pg_catalog.pg_get_functiondef('public.timetracker_ojt_delete_ot(uuid,uuid,text)'::regprocedure)
     NOT LIKE '%tt_ojt_ot_manager%' THEN
  RAISE EXCEPTION 'OJT edit/delete authorization source drift' USING ERRCODE='55000';
 END IF;
 IF pg_catalog.has_function_privilege('authenticated',
  'public.timetracker_ot_authority_set(uuid,uuid,text,text,boolean,boolean,text)','EXECUTE') THEN
  RAISE EXCEPTION 'App users can still mutate approval authority' USING ERRCODE='55000';
 END IF;
END;
$postflight$;
NOTIFY pgrst,'reload schema';
COMMIT;
