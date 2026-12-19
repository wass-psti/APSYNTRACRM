-- CP-TT-CLOCKOUT-CONFIRM-01 acceptance. Disposable database only; run through
-- scripts/cp-tt-clockout-confirm-01-disposable.sh. Everything is rolled back.
BEGIN;
CREATE FUNCTION public.t_ok(p boolean,m text) RETURNS void LANGUAGE plpgsql AS
$$ BEGIN IF p IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',m; END IF; RAISE NOTICE 'ok: %',m; END $$;
CREATE FUNCTION public.t_geo(lat numeric,lon numeric,age interval DEFAULT '0') RETURNS jsonb LANGUAGE sql VOLATILE AS
$$ SELECT jsonb_build_object('status','captured','source','browser-geolocation','latitude',lat,'longitude',lon,'accuracy',12,
 'capturedAt',to_char((clock_timestamp()-age) AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) $$;
CREATE FUNCTION public.t_iso(t timestamptz) RETURNS text LANGUAGE sql IMMUTABLE AS
$$ SELECT to_char(t AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') $$;
CREATE FUNCTION public.t_rec(id text,who text,tin timestamptz,tout timestamptz,auto boolean,closed timestamptz,extra jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('id',id,'ownerId','cloud:'||(SELECT v FROM public.fx WHERE k=who),
 'clockIn',jsonb_build_object('timestamp',t_iso(tin),'location','Office-Base Duty','department','Engineering'),
 'clockOut',CASE WHEN tout IS NULL THEN 'null'::jsonb ELSE jsonb_build_object('timestamp',t_iso(tout),'automatic',auto,
  'geo',CASE WHEN auto THEN jsonb_build_object('status','not_captured','source','server-auto-clockout','generatedAt',t_iso(closed))
   ELSE t_geo(10.3,123.9) END) END)||extra $$;
CREATE FUNCTION public.t_state(VARIADIC r jsonb[]) RETURNS void LANGUAGE sql AS
$$ UPDATE public.module_state_entries SET value=jsonb_build_object('version',1,'records',to_jsonb(r))::text
 WHERE workspace_id=(SELECT v FROM public.fx WHERE k='ws') $$;
CREATE FUNCTION public.t_as(who text) RETURNS void LANGUAGE sql AS
$$ SELECT set_config('harness.uid',(SELECT v::text FROM public.fx WHERE k=who),true),
 set_config('harness.ws',(SELECT v::text FROM public.fx WHERE k='ws'),true) $$;
CREATE FUNCTION public.t_fails(q text,pat text) RETURNS void LANGUAGE plpgsql AS
$$ BEGIN
 BEGIN EXECUTE q; EXCEPTION WHEN OTHERS THEN
  IF SQLERRM !~ pat THEN RAISE EXCEPTION 'FAIL: expected /%/, got %',pat,SQLERRM; END IF;
  RAISE NOTICE 'ok: refused: %',SQLERRM; RETURN; END;
 RAISE EXCEPTION 'FAIL: was allowed: %',q; END $$;

DO $$
DECLARE board uuid:=(SELECT v FROM fx WHERE k='board'); me uuid:=(SELECT v FROM fx WHERE k='office_emp');
 n timestamptz:=clock_timestamp(); before text; j jsonb; e jsonb; today date:=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date;
 clockin text:=format('SELECT timetracker_attendance_commit_v2(%L,''clock-in'',NULL,''Office-Base Duty'',''Engineering'',t_geo(10.305414,123.954441),NULL)',board);
BEGIN
 PERFORM t_as('office_emp');
 -- Policy start is the install time; pretend it was installed two days ago.
 PERFORM t_state(t_rec('old','office_emp',n-interval '30 hours',n-interval '20 hours',true,n-interval '20 hours'));
 PERFORM t_ok((timetracker_clock_snapshot(board)->'clockOutConfirm'->'pending')='null'::jsonb,'logs closed before the policy started are never asked about');
 EXECUTE clockin;
 UPDATE private.tt_clockout_confirm_policy SET effective_from=n-interval '10 days';

 -- Self clock-out and active sessions need nothing.
 PERFORM t_state(t_rec('self','office_emp',n-interval '12 hours',n-interval '2 hours',false,NULL),
  t_rec('open','office_emp',n-interval '1 hour',NULL,false,NULL));
 PERFORM t_ok((timetracker_clock_snapshot(board)->'clockOutConfirm'->'pending')='null'::jsonb,'own clock-out and active session need no confirmation');

 -- Automatic clock-out 2 hours ago.
 PERFORM t_state(t_rec('r1','office_emp',n-interval '12 hours',n-interval '2 hours',true,n-interval '2 hours'),
  t_rec('r2','mervin',n-interval '12 hours',n-interval '2 hours',true,n-interval '2 hours'));
 SELECT value INTO before FROM module_state_entries WHERE workspace_id=(SELECT v FROM fx WHERE k='ws');
 PERFORM t_ok(timetracker_clock_snapshot(board)#>>'{clockOutConfirm,pending,recordId}'='r1','automatic clock-out is waiting for the employee');
 PERFORM t_fails(clockin,'Clock out of your last session first');
 j:=timetracker_clockout_confirm_snapshot(board);
 PERFORM t_ok(jsonb_array_length(j->'rows')=2 AND NOT j::text ~ 'latitude','Log read lists every outstanding clock-out, without coordinates');

 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,''r2'',t_geo(10.3,123.9))',board),'No clock-out is waiting');
 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,NULL,t_geo(10.3,123.9))',board),'No clock-out is waiting');
 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,''r1'',NULL)',board),'GPS evidence required');
 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,''r1'',t_geo(10.3,123.9,''20 minutes''))',board),'expired');
 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,''r1'',t_geo(95,123.9))',board),'invalid');

 -- Far from any site on purpose: a clock-out is never geofenced.
 j:=timetracker_clockout_confirm(board,'r1',t_geo(14.599512,120.984222));
 PERFORM t_ok(j->>'mode'='COMMITTED' AND (j->>'confirmedAt')::timestamptz>=n,'clock-out recorded with server time, outside every geofence');
 e:=timetracker_clockout_confirm(board,'r1',t_geo(1,1));
 PERFORM t_ok(e->>'mode'='ALREADY_CONFIRMED' AND e->>'confirmedAt'=j->>'confirmedAt'
  AND (SELECT count(*) FROM private.tt_clockout_confirmations)=1,'second press keeps the first evidence');
 PERFORM t_ok((SELECT value FROM module_state_entries WHERE workspace_id=(SELECT v FROM fx WHERE k='ws'))=before,
  'attendance record (recorded clock-out, hours, OT) is byte-for-byte unchanged');
 EXECUTE clockin;
 RAISE NOTICE 'ok: clock-in allowed after the clock-out';

 e:=(SELECT x FROM jsonb_array_elements(timetracker_gps_snapshot(board,today-1,today,me)->'events') x WHERE x->>'kind'='out');
 PERFORM t_ok((e->>'latitude')::numeric=14.599512 AND abs(extract(epoch FROM (e->>'timestamp')::timestamptz-(j->>'confirmedAt')::timestamptz))<0.01,
  'GPS evidence shows where and when they really clocked out');
 PERFORM t_ok(NOT EXISTS(SELECT 1 FROM jsonb_array_elements(timetracker_gps_snapshot(board,today-1,today,NULL)->'events') x
  WHERE x->>'recordId'='r2' AND x->>'kind'='out'),'an unconfirmed clock-out never gets an invented location');

 -- Late OT approval reopened the session and it closed again after the press.
 PERFORM t_state(t_rec('r1','office_emp',n-interval '12 hours',n,true,clock_timestamp()+interval '1 second'));
 PERFORM t_ok(timetracker_clock_snapshot(board)#>>'{clockOutConfirm,pending,recordId}'='r1','session reopened for OT and closed again needs a new clock-out');
 -- Retroactive OT only moves the recorded time: the original press still counts.
 PERFORM t_state(t_rec('r1','office_emp',n-interval '12 hours',n+interval '1 hour',true,n-interval '2 hours'));
 PERFORM t_ok((timetracker_clock_snapshot(board)->'clockOutConfirm'->'pending')='null'::jsonb,'retroactive OT keeps the existing clock-out');

 -- HR correction releases the employee.
 PERFORM t_state(t_rec('r3','office_emp',n-interval '12 hours',n-interval '3 hours',true,n-interval '2 hours','{"timeHistory":[{"field":"clockIn"}]}'));
 PERFORM t_ok(timetracker_clock_snapshot(board)#>>'{clockOutConfirm,pending,recordId}'='r3','a clock-in correction does not release');
 PERFORM t_state(t_rec('r3','office_emp',n-interval '12 hours',n-interval '3 hours',true,n-interval '2 hours','{"timeHistory":[{"field":"clockOut"}]}'));
 PERFORM t_ok((timetracker_clock_snapshot(board)->'clockOutConfirm'->'pending')='null'::jsonb,'an HR clock-out correction releases the employee');

 -- Off switch.
 PERFORM t_state(t_rec('r4','office_emp',n-interval '12 hours',n-interval '2 hours',true,n-interval '2 hours'));
 UPDATE private.tt_clockout_confirm_policy SET enabled=false;
 PERFORM t_ok(timetracker_clock_snapshot(board)->'clockOutConfirm'='{"enabled":false,"pending":null}'::jsonb,'off switch clears the requirement');
 EXECUTE clockin;

 -- No row at all, and no session.
 DELETE FROM module_state_entries;
 PERFORM t_ok((timetracker_clock_snapshot(board)->'clockOutConfirm'->'pending')='null'::jsonb,'empty attendance state is handled');
 PERFORM set_config('harness.uid','',true);
 PERFORM t_fails(format('SELECT timetracker_clockout_confirm(%L,''r1'',t_geo(1,1))',board),'access required');
END $$;
SELECT t_ok(NOT has_function_privilege('anon','public.timetracker_clockout_confirm(uuid,text,jsonb)','EXECUTE')
 AND has_function_privilege('authenticated','public.timetracker_clockout_confirm(uuid,text,jsonb)','EXECUTE')
 AND NOT has_table_privilege('authenticated','private.tt_clockout_confirmations','SELECT')
 AND NOT has_function_privilege('authenticated','private.tt_clockout_confirm_rows(jsonb,uuid,uuid)','EXECUTE'),'grants');
-- 25,000-record state, the contract maximum.
UPDATE private.tt_clockout_confirm_policy SET enabled=true;
INSERT INTO module_state_entries(workspace_id,module_id,state_key,scope,owner_key,value)
SELECT (SELECT v FROM fx WHERE k='ws'),'time-tracker','timetracker.attendance.v1','shared','*',
 jsonb_build_object('version',1,'records',(SELECT jsonb_agg(t_rec('b'||g,'mervin',now()-interval '12 hours',now()-interval '2 hours',true,now()-interval '2 hours')) FROM generate_series(1,25000) g))::text;
\timing on
SELECT count(*) AS log_rows_at_contract_max FROM private.tt_clockout_confirm_rows(private.tt_attendance_state((SELECT v FROM fx WHERE k='ws')),(SELECT v FROM fx WHERE k='ws'),NULL);
\timing off
ROLLBACK;
\echo PASS: CP-TT-CLOCKOUT-CONFIRM-01
