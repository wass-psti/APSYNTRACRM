-- CP-TT-UNIFIED-OJT-POLICY-05: authorized per-intern rule and attendance metadata.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

-- Capture actor identity at the time of the audit event, not at display time.
ALTER TABLE private.tt_ojt_audit ADD COLUMN actor_display_name text, ADD COLUMN actor_module_role text;
CREATE FUNCTION private.tt_ojt_audit_capture_actor()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $f$
BEGIN
 IF NEW.action IN ('admin-create','admin-edit','admin-correct-time','offsite-note-corrected','late-rule-changed') THEN
  NEW.actor_display_name:=COALESCE((SELECT NULLIF(btrim(p.display_name),'') FROM public.profiles p WHERE p.id=NEW.actor_id),'TimeTracker administrator');
  NEW.actor_module_role:=COALESCE(private.tt_role_in_workspace(NEW.actor_id,NEW.workspace_id),public.module_role_for('time-tracker',NEW.actor_id),'Administrator');
 END IF;
 RETURN NEW;
END;
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_audit_capture_actor() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER tt_ojt_audit_capture_actor BEFORE INSERT ON private.tt_ojt_audit
 FOR EACH ROW EXECUTE FUNCTION private.tt_ojt_audit_capture_actor();
CREATE INDEX tt_ojt_audit_record_metadata_idx ON private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,id)
 WHERE action IN ('admin-create','admin-edit','admin-correct-time','offsite-note-corrected');

-- Same role gate as employee late-rule management. Change future sessions only.
CREATE FUNCTION public.timetracker_ojt_late_rule_set(p_board_id uuid,p_intern_id uuid,p_expected_rule text,p_rule text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); prior private.tt_ojt_interns; why text:=btrim(COALESCE(p_reason,''));
BEGIN
 IF NOT COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('System Admin','IT Administrator','HR'),false)
 THEN RAISE EXCEPTION 'Late policy administration denied' USING ERRCODE='42501'; END IF;
 IF p_intern_id IS NULL OR p_rule IS NULL OR p_rule NOT IN ('standard','extended','flexible')
 OR p_expected_rule IS NULL OR p_expected_rule NOT IN ('standard','extended','flexible') OR length(why) NOT BETWEEN 1 AND 500
 THEN RAISE EXCEPTION 'Invalid intern rule or reason' USING ERRCODE='22023'; END IF;
 -- Roster edits already take the roster row before the intern advisory lock.
 SELECT * INTO prior FROM private.tt_ojt_interns WHERE id=p_intern_id AND workspace_id=ws AND board_id=p_board_id AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern unavailable' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||p_intern_id::text,0));
 IF prior.late_rule IS DISTINCT FROM p_expected_rule THEN RAISE EXCEPTION 'Refresh intern rule' USING ERRCODE='40001'; END IF;
 IF prior.late_rule IS DISTINCT FROM p_rule THEN
  UPDATE private.tt_ojt_interns SET late_rule=p_rule,updated_at=clock_timestamp() WHERE id=p_intern_id;
  INSERT INTO private.tt_ojt_audit(workspace_id,board_id,actor_id,intern_id,action,before_row,after_row,reason)
  VALUES(ws,p_board_id,auth.uid(),p_intern_id,'late-rule-changed',jsonb_build_object('late_rule',prior.late_rule),
   jsonb_build_object('late_rule',p_rule),why);
 END IF;
 RETURN jsonb_build_object('contract','tt-ojt-late-rule-1','actorId',auth.uid(),'workspaceId',ws,'boardId',p_board_id,
  'internId',p_intern_id,'rule',p_rule);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_late_rule_set(uuid,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_late_rule_set(uuid,uuid,text,text,text) TO authenticated;

-- Scoped rule list for HR as well as existing roster administrators, without
-- exposing shared-account administration or granting roster writes.
CREATE FUNCTION public.timetracker_ojt_late_rules(p_board_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id);
BEGIN
 IF NOT COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('System Admin','IT Administrator','HR'),false)
 THEN RAISE EXCEPTION 'Late policy administration denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('contract','tt-ojt-late-rules-1','actorId',auth.uid(),'workspaceId',ws,'boardId',p_board_id,
 'interns',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'name',i.display_name,'rule',i.late_rule) ORDER BY i.display_name,i.id)
 FROM private.tt_ojt_interns i WHERE i.workspace_id=ws AND i.board_id=p_board_id AND i.active),'[]'::jsonb));
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_late_rules(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_late_rules(uuid) TO authenticated;

-- HR may correct only the work note through this narrow RPC. No time,
-- location, credit, roster, or GPS write capability is conferred.
CREATE FUNCTION public.timetracker_ojt_note_correct(p_board_id uuid,p_record_id uuid,p_expected_revision bigint,p_note text,p_reason text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $f$
DECLARE ws uuid:=private.tt_ojt_scope(p_board_id); prior private.tt_ojt_attendance; changed private.tt_ojt_attendance;
 intern uuid; note text:=NULLIF(btrim(COALESCE(p_note,'')),''); why text:=btrim(COALESCE(p_reason,''));
BEGIN
 IF NOT COALESCE(private.tt_role_in_workspace(auth.uid(),ws) IN ('System Admin','HR'),false)
 THEN RAISE EXCEPTION 'HR or System Admin required' USING ERRCODE='42501'; END IF;
 IF p_expected_revision IS NULL OR p_expected_revision<1 OR length(COALESCE(note,''))>500 OR length(why) NOT BETWEEN 1 AND 500
 THEN RAISE EXCEPTION 'Invalid note correction' USING ERRCODE='22023'; END IF;
 SELECT a.intern_id INTO intern FROM private.tt_ojt_attendance a WHERE a.id=p_record_id AND a.workspace_id=ws AND a.board_id=p_board_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Intern attendance unavailable' USING ERRCODE='PT409'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(ws::text||':tt-ojt:'||intern::text,0));
 SELECT * INTO prior FROM private.tt_ojt_attendance WHERE id=p_record_id AND workspace_id=ws AND board_id=p_board_id AND intern_id=intern FOR UPDATE;
 IF NOT FOUND OR prior.revision IS DISTINCT FROM p_expected_revision THEN RAISE EXCEPTION 'OJT_REVISION_CONFLICT' USING ERRCODE='40001'; END IF;
 IF prior.location<>'Offsite (Home)' THEN RAISE EXCEPTION 'Offsite attendance required' USING ERRCODE='22023'; END IF;
 IF note IS NULL OR note IS NOT DISTINCT FROM prior.work_note THEN RAISE EXCEPTION 'Enter a changed nonempty offsite note' USING ERRCODE='22023'; END IF;
 UPDATE private.tt_ojt_attendance SET work_note=note WHERE id=prior.id RETURNING * INTO changed;
 INSERT INTO private.tt_ojt_audit(workspace_id,board_id,intern_id,record_id,actor_id,action,before_row,after_row,reason)
 VALUES(ws,p_board_id,intern,prior.id,auth.uid(),'offsite-note-corrected',to_jsonb(prior),to_jsonb(changed),why);
 RETURN jsonb_build_object('contract','tt-ojt-note-correct-1','actorId',auth.uid(),'workspaceId',ws,'boardId',p_board_id,
 'recordId',prior.id,'revision',changed.revision);
END;
$f$;
REVOKE ALL ON FUNCTION public.timetracker_ojt_note_correct(uuid,uuid,bigint,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_ojt_note_correct(uuid,uuid,bigint,text,text) TO authenticated;

-- Display-only projection from append-only evidence. Older actor metadata was
-- not captured at event time; do not present current profile/role as historical fact.
CREATE FUNCTION private.tt_ojt_attendance_metadata(a private.tt_ojt_attendance)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $f$
 SELECT jsonb_build_object('revision',a.revision,
 'manualEntry',(SELECT jsonb_build_object('addedByName',COALESCE(h.actor_display_name,'Historical administrator'),
  'addedByRole',h.actor_module_role,'reason',h.reason,'addedAt',h.created_at)
  FROM private.tt_ojt_audit h WHERE h.workspace_id=a.workspace_id AND h.board_id=a.board_id
   AND h.intern_id=a.intern_id AND h.record_id=a.id AND h.action='admin-create' ORDER BY h.id LIMIT 1),
 'noteHistory',COALESCE((SELECT jsonb_agg(x.item ORDER BY x.id) FROM (
  SELECT h.id,jsonb_build_object('previous',h.before_row->>'work_note','note',h.after_row->>'work_note',
   'changedByName',COALESCE(h.actor_display_name,'Historical administrator'),'changedByRole',h.actor_module_role,
   'changedAt',h.created_at) item
  FROM private.tt_ojt_audit h WHERE h.workspace_id=a.workspace_id AND h.board_id=a.board_id
   AND h.intern_id=a.intern_id AND h.record_id=a.id
   AND h.action IN ('admin-edit','admin-correct-time','offsite-note-corrected')
   AND h.before_row->>'work_note' IS DISTINCT FROM h.after_row->>'work_note'
  ORDER BY h.id DESC LIMIT 20) x),'[]'::jsonb))
$f$;
REVOKE ALL ON FUNCTION private.tt_ojt_attendance_metadata(private.tt_ojt_attendance) FROM PUBLIC,anon,authenticated,service_role;

DO $readers$
DECLARE target regprocedure; d text;
 anchor constant text:='''shiftPolicy'',private.tt_ojt_signed_policy((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id))';
BEGIN
 FOREACH target IN ARRAY ARRAY[
 'public.timetracker_shared_read_snapshot(uuid,uuid)'::regprocedure,
 'public.timetracker_ojt_admin_attendance(uuid)'::regprocedure,
 'public.timetracker_ojt_snapshot(uuid,uuid)'::regprocedure
 ] LOOP
  d:=pg_get_functiondef(target);
  IF cardinality(string_to_array(d,anchor))<>2 THEN RAISE EXCEPTION 'OJT metadata reader drift: %',target USING ERRCODE='55000'; END IF;
  EXECUTE replace(d,anchor,anchor||
   ',''attendanceMetadata'',private.tt_ojt_attendance_metadata((SELECT z FROM private.tt_ojt_attendance z WHERE z.id=a.id))');
 END LOOP;
END;
$readers$;
NOTIFY pgrst,'reload schema';
COMMIT;
