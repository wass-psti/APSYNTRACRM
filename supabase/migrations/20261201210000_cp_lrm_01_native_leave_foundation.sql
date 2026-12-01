-- CP-LRM-01: native TimeTracker leave domain (no attendance or OT writes).
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='90s';

CREATE TABLE private.tt_lrm_types (
 id text PRIMARY KEY, name text NOT NULL,
 pay_classification text NOT NULL,
 deduction text NOT NULL CHECK (deduction IN ('working_days','none','unconfigured')),
 single_day boolean NOT NULL DEFAULT false
);
INSERT INTO private.tt_lrm_types VALUES
 ('vacation','Vacation Leave','Standard Paid','working_days',false),
 ('sick','Sick Leave','Standard Paid','working_days',false),
 ('birthday','Birthday Leave','Special Paid','working_days',true),
 ('bereavement','Bereavement Leave','Special Paid','working_days',false),
 ('paternity_maternity','Paternity/Maternity Leave','Statutory Paid','unconfigured',false),
 ('emergency','Emergency Leave','Discretionary Paid','working_days',false),
 ('official','Official Business / Leave','Company Paid','none',false),
 ('vl_eo_002_sec24','VL-EO-002-SEC2.4','Policy Exemption','unconfigured',false);

CREATE TABLE private.tt_lrm_requests (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 employee_id uuid NOT NULL REFERENCES public.profiles(id),
 employee_name text NOT NULL,
 department text NOT NULL,
 type_id text NOT NULL REFERENCES private.tt_lrm_types(id),
 start_date date NOT NULL, end_date date NOT NULL,
 working_days integer NOT NULL CHECK (working_days>0),
 calendar_days integer NOT NULL CHECK (calendar_days>0),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'Pending'
   CHECK(status IN ('Pending','Approved','Approved Without Pay','Rejected','Cancelled')),
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reviewed_by uuid REFERENCES public.profiles(id),
 reviewed_at timestamptz,
 review_comment text,
 CHECK(end_date>=start_date AND calendar_days=end_date-start_date+1
       AND working_days<=calendar_days),
 UNIQUE(workspace_id,id)
);
CREATE INDEX tt_lrm_requests_owner ON private.tt_lrm_requests(workspace_id,employee_id,start_date,end_date);
CREATE INDEX tt_lrm_requests_status ON private.tt_lrm_requests(workspace_id,status,submitted_at DESC);

CREATE TABLE private.tt_lrm_balances (
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 employee_id uuid NOT NULL REFERENCES public.profiles(id),
 type_id text NOT NULL REFERENCES private.tt_lrm_types(id),
 allocated numeric(12,2) NOT NULL DEFAULT 0 CHECK (allocated>=0),
 used numeric(12,2) NOT NULL DEFAULT 0 CHECK (used>=0 AND used<=allocated),
 PRIMARY KEY(workspace_id,employee_id,type_id)
);
CREATE TABLE private.tt_lrm_ledger (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 employee_id uuid NOT NULL,
 type_id text NOT NULL,
 request_id uuid,
 operation_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.profiles(id),
 kind text NOT NULL CHECK(kind IN ('allocation','adjustment','deduction','reversal')),
 allocated_delta numeric(12,2) NOT NULL DEFAULT 0,
 used_delta numeric(12,2) NOT NULL DEFAULT 0,
 note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(workspace_id,employee_id,type_id) REFERENCES private.tt_lrm_balances(workspace_id,employee_id,type_id),
 FOREIGN KEY(workspace_id,request_id) REFERENCES private.tt_lrm_requests(workspace_id,id),
 UNIQUE(workspace_id,actor_id,operation_id,kind),
 CHECK((kind='deduction' AND request_id IS NOT NULL AND allocated_delta=0 AND used_delta>0)
   OR (kind='reversal' AND request_id IS NOT NULL AND allocated_delta=0 AND used_delta<0)
   OR (kind IN ('allocation','adjustment') AND request_id IS NULL AND used_delta=0 AND allocated_delta<>0))
);
CREATE UNIQUE INDEX tt_lrm_one_deduction ON private.tt_lrm_ledger(request_id) WHERE kind='deduction';
CREATE UNIQUE INDEX tt_lrm_one_reversal ON private.tt_lrm_ledger(request_id) WHERE kind='reversal';
CREATE TABLE private.tt_lrm_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 request_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.profiles(id),
 actor_name text NOT NULL,
 previous_status text,
 new_status text NOT NULL,
 comment text,
 used_delta numeric(12,2) NOT NULL DEFAULT 0,
 ledger_id uuid REFERENCES private.tt_lrm_ledger(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(workspace_id,request_id) REFERENCES private.tt_lrm_requests(workspace_id,id)
);
CREATE INDEX tt_lrm_history_request ON private.tt_lrm_history(workspace_id,request_id,created_at);
CREATE TABLE private.tt_lrm_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES public.workspaces(id),
 recipient_id uuid NOT NULL REFERENCES public.profiles(id),
 request_id uuid,
 event text NOT NULL,
 message text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz,
 FOREIGN KEY(workspace_id,request_id) REFERENCES private.tt_lrm_requests(workspace_id,id)
);
CREATE INDEX tt_lrm_notification_recipient ON private.tt_lrm_notifications(workspace_id,recipient_id,created_at DESC);

ALTER TABLE private.tt_lrm_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_lrm_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_lrm_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_lrm_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_lrm_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.tt_lrm_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tt_lrm_types,private.tt_lrm_requests,private.tt_lrm_balances,
 private.tt_lrm_ledger,private.tt_lrm_history,private.tt_lrm_notifications
 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.tt_lrm_immutable() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $f$
 BEGIN RAISE EXCEPTION 'LRM audit records are append-only' USING ERRCODE='55000'; END $f$;
CREATE TRIGGER tt_lrm_ledger_immutable BEFORE UPDATE OR DELETE ON private.tt_lrm_ledger
 FOR EACH ROW EXECUTE FUNCTION private.tt_lrm_immutable();
CREATE TRIGGER tt_lrm_history_immutable BEFORE UPDATE OR DELETE ON private.tt_lrm_history
 FOR EACH ROW EXECUTE FUNCTION private.tt_lrm_immutable();

-- Shared OJT logins are excluded from this first migration because their user UUID
-- is not an individual employee identity. Never pool private leave information.
CREATE FUNCTION private.tt_lrm_is_employee(p_workspace uuid,p_user uuid) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $f$
 SELECT EXISTS(
   SELECT 1 FROM public.profiles p JOIN public.workspace_members m ON m.user_id=p.id
   WHERE p.id=p_user AND p.status='active' AND m.workspace_id=p_workspace AND m.active
   AND private.tt_role_in_workspace(p_user,p_workspace) IS NOT NULL
 ) AND NOT EXISTS(
   SELECT 1 FROM private.tt_ojt_shared_accounts g
   WHERE g.workspace_id=p_workspace AND g.shared_user_id=p_user
 ) $f$;

CREATE FUNCTION private.tt_lrm_role(p_workspace uuid) RETURNS text
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
 BEGIN
 IF auth.uid() IS NULL OR NOT private.tt_lrm_is_employee(p_workspace,auth.uid()) THEN
   RAISE EXCEPTION 'Individual active TimeTracker workspace identity required' USING ERRCODE='42501';
 END IF;
 RETURN private.tt_role_in_workspace(auth.uid(),p_workspace);
 END $f$;

CREATE FUNCTION private.tt_lrm_working_days(p_start date,p_end date) RETURNS integer
 LANGUAGE sql IMMUTABLE STRICT SET search_path='' AS $f$
 SELECT count(*)::integer FROM pg_catalog.generate_series(0,p_end-p_start) AS d(n)
 WHERE extract(isodow FROM (p_start+d.n)) BETWEEN 1 AND 5 $f$;

CREATE FUNCTION private.tt_lrm_notify_reviewers(p_workspace uuid,p_request uuid,p_event text,p_message text)
 RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
 INSERT INTO private.tt_lrm_notifications(workspace_id,recipient_id,request_id,event,message)
 SELECT p_workspace,m.user_id,p_request,p_event,p_message
 FROM public.workspace_members m WHERE m.workspace_id=p_workspace AND m.active
 AND m.user_id<>auth.uid() AND private.tt_lrm_is_employee(p_workspace,m.user_id)
 AND private.tt_role_in_workspace(m.user_id,p_workspace) IN ('HR','System Admin')
 GROUP BY m.user_id $f$;

CREATE FUNCTION public.timetracker_lrm_submit(p_workspace uuid,p_id uuid,p_type text,
 p_start date,p_end date,p_reason text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
 DECLARE v_user uuid:=auth.uid(); v_row private.tt_lrm_requests%ROWTYPE;
 v_name text; v_department text; v_days integer; v_type private.tt_lrm_types%ROWTYPE;
 v_reason text:=btrim(coalesce(p_reason,''));
 BEGIN
 PERFORM private.tt_lrm_role(p_workspace);
 IF p_id IS NULL OR p_start IS NULL OR p_end IS NULL OR p_end<p_start
  OR NOT isfinite(p_start) OR NOT isfinite(p_end) OR p_end-p_start>3660
  OR length(v_reason) NOT BETWEEN 1 AND 2000 THEN
  RAISE EXCEPTION 'Valid finite leave dates and reason required' USING ERRCODE='22023';
 END IF;
 -- Serializes duplicate and overlapping submissions by employee, including network retries.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  p_workspace::text||':lrm:'||v_user::text,0));
 SELECT * INTO v_row FROM private.tt_lrm_requests WHERE id=p_id;
 IF FOUND THEN
  IF v_row.workspace_id=p_workspace AND v_row.employee_id=v_user AND v_row.type_id=p_type
    AND v_row.start_date=p_start AND v_row.end_date=p_end AND v_row.reason=v_reason THEN
   RETURN to_jsonb(v_row);
  END IF;
  RAISE EXCEPTION 'Request key already used for a different submission' USING ERRCODE='23505';
 END IF;
 SELECT * INTO v_type FROM private.tt_lrm_types WHERE id=p_type;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid leave type' USING ERRCODE='22023'; END IF;
 v_days:=private.tt_lrm_working_days(p_start,p_end);
 IF v_days<1 OR (v_type.single_day AND p_start<>p_end) THEN
  RAISE EXCEPTION 'Leave must include working days; birthday leave is one day' USING ERRCODE='22023';
 END IF;
 SELECT p.display_name,d.department INTO v_name,v_department
 FROM public.profiles p LEFT JOIN private.tt_employee_departments d
 ON d.user_id=p.id AND d.workspace_id=p_workspace WHERE p.id=v_user;
 IF v_department IS NULL OR v_name IS NULL THEN
  RAISE EXCEPTION 'Verified employee department and name required' USING ERRCODE='22023';
 END IF;
 -- Conservative temporary overlap guard; configurable policy is not yet confirmed.
 IF EXISTS(SELECT 1 FROM private.tt_lrm_requests r WHERE r.workspace_id=p_workspace
  AND r.employee_id=v_user AND r.status IN ('Pending','Approved','Approved Without Pay')
  AND r.start_date<=p_end AND r.end_date>=p_start) THEN
  RAISE EXCEPTION 'Overlapping leave request; contact HR for resolution' USING ERRCODE='PT409';
 END IF;
 INSERT INTO private.tt_lrm_requests(id,workspace_id,employee_id,employee_name,department,
  type_id,start_date,end_date,working_days,calendar_days,reason)
 VALUES(p_id,p_workspace,v_user,v_name,v_department,p_type,p_start,p_end,v_days,p_end-p_start+1,v_reason)
 RETURNING * INTO v_row;
 INSERT INTO private.tt_lrm_history(workspace_id,request_id,actor_id,actor_name,new_status)
 VALUES(p_workspace,p_id,v_user,v_name,'Pending');
 INSERT INTO private.tt_lrm_notifications(workspace_id,recipient_id,request_id,event,message)
 VALUES(p_workspace,v_user,p_id,'submitted','Leave request submitted.');
 PERFORM private.tt_lrm_notify_reviewers(p_workspace,p_id,'awaiting_review','New leave request awaiting review.');
 RETURN to_jsonb(v_row);
 END $f$;

CREATE FUNCTION public.timetracker_lrm_adjust(p_workspace uuid,p_operation uuid,p_employee uuid,
 p_type text,p_delta numeric,p_note text) RETURNS jsonb
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
 DECLARE v_actor uuid:=auth.uid(); v_role text:=private.tt_lrm_role(p_workspace);
 v_balance private.tt_lrm_balances%ROWTYPE; v_entry private.tt_lrm_ledger%ROWTYPE;
 v_note text:=btrim(coalesce(p_note,''));
 BEGIN
 IF v_role NOT IN ('HR','System Admin') THEN
  RAISE EXCEPTION 'LRM reviewer role required' USING ERRCODE='42501'; END IF;
 IF p_operation IS NULL OR p_employee IS NULL OR p_delta IS NULL OR p_delta=0
 OR p_delta::text IN ('NaN','Infinity','-Infinity') OR abs(p_delta)>1000000
 OR p_delta<>round(p_delta,2) OR length(v_note) NOT BETWEEN 1 AND 2000 THEN
  RAISE EXCEPTION 'Valid credit adjustment and reason required' USING ERRCODE='22023'; END IF;
 IF NOT private.tt_lrm_is_employee(p_workspace,p_employee)
 OR NOT EXISTS(SELECT 1 FROM private.tt_lrm_types WHERE id=p_type AND deduction='working_days') THEN
  RAISE EXCEPTION 'Active employee and configured deductible leave type required' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
  p_workspace::text||':lrm:adjust:'||v_actor::text||':'||p_operation::text,0));
 SELECT * INTO v_entry FROM private.tt_lrm_ledger WHERE workspace_id=p_workspace
 AND actor_id=v_actor AND operation_id=p_operation AND kind IN ('allocation','adjustment');
 IF FOUND THEN
  IF v_entry.employee_id<>p_employee OR v_entry.type_id<>p_type OR v_entry.allocated_delta<>p_delta
    OR v_entry.note<>v_note THEN
   RAISE EXCEPTION 'Adjustment key already used' USING ERRCODE='23505'; END IF;
  SELECT * INTO v_balance FROM private.tt_lrm_balances WHERE workspace_id=p_workspace
    AND employee_id=p_employee AND type_id=p_type;
  RETURN to_jsonb(v_balance);
 END IF;
 INSERT INTO private.tt_lrm_balances(workspace_id,employee_id,type_id)
 VALUES(p_workspace,p_employee,p_type) ON CONFLICT DO NOTHING;
 SELECT * INTO v_balance FROM private.tt_lrm_balances WHERE workspace_id=p_workspace
 AND employee_id=p_employee AND type_id=p_type FOR UPDATE;
 IF v_balance.allocated+p_delta<v_balance.used THEN
  RAISE EXCEPTION 'Adjustment would reduce allocation below used credits' USING ERRCODE='22023'; END IF;
 UPDATE private.tt_lrm_balances SET allocated=allocated+p_delta
 WHERE workspace_id=p_workspace AND employee_id=p_employee AND type_id=p_type RETURNING * INTO v_balance;
 INSERT INTO private.tt_lrm_ledger(workspace_id,employee_id,type_id,operation_id,actor_id,kind,allocated_delta,note)
 VALUES(p_workspace,p_employee,p_type,p_operation,v_actor,
  CASE WHEN p_delta>0 THEN 'allocation' ELSE 'adjustment' END,p_delta,v_note);
 INSERT INTO private.tt_lrm_notifications(workspace_id,recipient_id,event,message)
 VALUES(p_workspace,p_employee,'balance_changed','Your leave credits were adjusted.');
 RETURN to_jsonb(v_balance);
 END $f$;

CREATE FUNCTION public.timetracker_lrm_decide(p_workspace uuid,p_id uuid,p_status text,p_comment text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
 DECLARE v_actor uuid:=auth.uid(); v_role text:=private.tt_lrm_role(p_workspace);
 v_row private.tt_lrm_requests%ROWTYPE; v_type private.tt_lrm_types%ROWTYPE;
 v_balance private.tt_lrm_balances%ROWTYPE; v_ledger uuid; v_delta numeric:=0;
 v_comment text:=nullif(btrim(p_comment),''); v_actor_name text;
 BEGIN
 IF p_status IS NULL OR p_status NOT IN ('Approved','Approved Without Pay','Rejected','Cancelled')
 OR length(coalesce(v_comment,''))>2000 OR (p_status='Rejected' AND v_comment IS NULL) THEN
  RAISE EXCEPTION 'Invalid decision or missing rejection feedback' USING ERRCODE='22023'; END IF;
 SELECT * INTO v_row FROM private.tt_lrm_requests WHERE workspace_id=p_workspace AND id=p_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Request unavailable' USING ERRCODE='42501'; END IF;
 IF p_status='Cancelled' THEN
  IF v_row.employee_id<>v_actor THEN
   RAISE EXCEPTION 'Only the employee may cancel their pending request' USING ERRCODE='42501'; END IF;
 ELSE
  IF v_role NOT IN ('HR','System Admin') OR v_row.employee_id=v_actor THEN
   RAISE EXCEPTION 'Reviewer role required; self-approval prohibited' USING ERRCODE='42501'; END IF;
 END IF;
 IF v_row.status=p_status THEN
  IF v_row.reviewed_by IS DISTINCT FROM v_actor OR v_row.review_comment IS DISTINCT FROM v_comment THEN
   RAISE EXCEPTION 'Decision already recorded' USING ERRCODE='PT409'; END IF;
  RETURN to_jsonb(v_row);
 END IF;
 IF v_row.status<>'Pending' THEN
  RAISE EXCEPTION 'Only pending requests may be decided; approved cancellation policy is not configured'
   USING ERRCODE='PT409'; END IF;
 IF p_status='Approved' THEN
  SELECT * INTO v_type FROM private.tt_lrm_types WHERE id=v_row.type_id;
  IF v_type.deduction='unconfigured' THEN
   RAISE EXCEPTION 'Paid approval requires confirmed special leave policy' USING ERRCODE='22023'; END IF;
  IF v_type.deduction='working_days' THEN
   SELECT * INTO v_balance FROM private.tt_lrm_balances WHERE workspace_id=p_workspace
   AND employee_id=v_row.employee_id AND type_id=v_row.type_id FOR UPDATE;
   IF NOT FOUND OR v_balance.allocated-v_balance.used<v_row.working_days THEN
    RAISE EXCEPTION 'Insufficient leave credits' USING ERRCODE='22023'; END IF;
   v_delta:=v_row.working_days;
   UPDATE private.tt_lrm_balances SET used=used+v_delta WHERE workspace_id=p_workspace
   AND employee_id=v_row.employee_id AND type_id=v_row.type_id;
   INSERT INTO private.tt_lrm_ledger(workspace_id,employee_id,type_id,request_id,operation_id,
    actor_id,kind,used_delta,note) VALUES(p_workspace,v_row.employee_id,v_row.type_id,p_id,p_id,
    v_actor,'deduction',v_delta,'Approved paid leave') RETURNING id INTO v_ledger;
  END IF;
 END IF;
 SELECT display_name INTO v_actor_name FROM public.profiles WHERE id=v_actor;
 UPDATE private.tt_lrm_requests SET status=p_status,reviewed_by=v_actor,
 reviewed_at=clock_timestamp(),review_comment=v_comment WHERE id=p_id RETURNING * INTO v_row;
 INSERT INTO private.tt_lrm_history(workspace_id,request_id,actor_id,actor_name,previous_status,new_status,
  comment,used_delta,ledger_id) VALUES(p_workspace,p_id,v_actor,v_actor_name,'Pending',p_status,
  v_comment,v_delta,v_ledger);
 INSERT INTO private.tt_lrm_notifications(workspace_id,recipient_id,request_id,event,message)
 VALUES(p_workspace,v_row.employee_id,p_id,'decision','Leave request: '||p_status||'.');
 IF p_status='Cancelled' THEN
  PERFORM private.tt_lrm_notify_reviewers(p_workspace,p_id,'cancelled','Pending leave request cancelled.');
 END IF;
 RETURN to_jsonb(v_row);
 END $f$;

-- Owner-only private records for employees; reviewers see the workspace.
-- No shared attendance read policy is reused for sensitive leave reasons.
CREATE FUNCTION public.timetracker_lrm_snapshot(p_workspace uuid) RETURNS jsonb
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $f$
 DECLARE v_actor uuid:=auth.uid(); v_role text:=private.tt_lrm_role(p_workspace);
 v_review boolean:=v_role IN ('HR','System Admin');
 BEGIN
 RETURN jsonb_build_object('contract','tt-lrm-1','workspace_id',p_workspace,'actor_id',v_actor,
 'role',v_role,'can_review',v_review,'today',(now() AT TIME ZONE 'Asia/Manila')::date,
 'profile',(SELECT jsonb_build_object('id',p.id,'name',p.display_name,'department',d.department)
  FROM public.profiles p LEFT JOIN private.tt_employee_departments d ON d.user_id=p.id
  AND d.workspace_id=p_workspace WHERE p.id=v_actor),
 'types',(SELECT jsonb_agg(to_jsonb(t) ORDER BY t.name) FROM private.tt_lrm_types t),
 'employees',coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'department',d.department)
  ORDER BY p.display_name) FROM public.profiles p LEFT JOIN private.tt_employee_departments d
  ON d.user_id=p.id AND d.workspace_id=p_workspace
  WHERE v_review AND private.tt_lrm_is_employee(p_workspace,p.id)),'[]'::jsonb),
 'requests',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.submitted_at DESC)
  FROM private.tt_lrm_requests r WHERE r.workspace_id=p_workspace
  AND (v_review OR r.employee_id=v_actor)),'[]'::jsonb),
 'balances',coalesce((SELECT jsonb_agg(to_jsonb(b)||jsonb_build_object('remaining',b.allocated-b.used))
  FROM private.tt_lrm_balances b WHERE b.workspace_id=p_workspace AND (v_review OR b.employee_id=v_actor)),'[]'::jsonb),
 'history',coalesce((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC)
  FROM private.tt_lrm_history h JOIN private.tt_lrm_requests r
  ON r.id=h.request_id AND r.workspace_id=h.workspace_id WHERE h.workspace_id=p_workspace
  AND (v_review OR r.employee_id=v_actor)),'[]'::jsonb),
 'ledger',coalesce((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.created_at DESC)
  FROM private.tt_lrm_ledger l WHERE l.workspace_id=p_workspace
  AND (v_review OR l.employee_id=v_actor)),'[]'::jsonb),
 'notifications',coalesce((SELECT jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC)
  FROM private.tt_lrm_notifications n WHERE n.workspace_id=p_workspace
  AND n.recipient_id=v_actor),'[]'::jsonb));
 END $f$;

CREATE FUNCTION public.timetracker_lrm_mark_read(p_workspace uuid,p_id uuid) RETURNS void
 LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $f$
 BEGIN
 PERFORM private.tt_lrm_role(p_workspace);
 UPDATE private.tt_lrm_notifications SET read_at=coalesce(read_at,clock_timestamp())
 WHERE workspace_id=p_workspace AND recipient_id=auth.uid() AND id=p_id;
 END $f$;

REVOKE ALL ON FUNCTION private.tt_lrm_immutable(),private.tt_lrm_is_employee(uuid,uuid),
 private.tt_lrm_role(uuid),private.tt_lrm_working_days(date,date),
 private.tt_lrm_notify_reviewers(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.timetracker_lrm_submit(uuid,uuid,text,date,date,text),
 public.timetracker_lrm_adjust(uuid,uuid,uuid,text,numeric,text),
 public.timetracker_lrm_decide(uuid,uuid,text,text),public.timetracker_lrm_snapshot(uuid),
 public.timetracker_lrm_mark_read(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.timetracker_lrm_submit(uuid,uuid,text,date,date,text),
 public.timetracker_lrm_adjust(uuid,uuid,uuid,text,numeric,text),
 public.timetracker_lrm_decide(uuid,uuid,text,text),public.timetracker_lrm_snapshot(uuid),
 public.timetracker_lrm_mark_read(uuid,uuid) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
