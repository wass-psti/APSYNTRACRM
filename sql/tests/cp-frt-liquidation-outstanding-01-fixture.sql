-- Disposable lifecycle fixture; uses the four synthetic actors from actor-name acceptance.
-- Do not apply to production.
CREATE TEMP TABLE frt_outstanding_cases(
 id uuid PRIMARY KEY,title text NOT NULL,expected_outstanding boolean NOT NULL,expected_overdue boolean NOT NULL
);
CREATE TEMP TABLE frt_outstanding_before(actor uuid,limit_rows integer,receipt jsonb,PRIMARY KEY(actor,limit_rows));
CREATE TEMP TABLE frt_outstanding_metadata AS
 SELECT proowner,proacl,provolatile,prosecdef,proconfig,prorettype FROM pg_proc
 WHERE oid='public.frt_register_page(uuid,text,text,integer)'::regprocedure;
GRANT SELECT,INSERT ON frt_outstanding_before TO authenticated;

DO $fixture$
DECLARE w uuid:='00000000-0000-4000-8000-000000000001';
 finance uuid:='00000000-0000-4000-8000-000000000051';
 requester uuid:='00000000-0000-4000-8000-000000000052';
 req uuid; label text; amount text; bank_date timestamptz; snap jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub',finance::text,true);
 FOREACH label IN ARRAY ARRAY['Partial approved','Settled approved','Unsubmitted','Future deadline','No execution',
   'Closed partial legacy','Closed settled','Rejected legacy','Settled awaiting review'] LOOP
  INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
    date_needed,description,total_amount,created_at,finance_approved_at,status)
  SELECT w,id,requester,'QA-OUTSTANDING-'||gen_random_uuid(),'QA outstanding '||label,'IT','OPEX',
    current_date,'Disposable fixture',100,now()-interval '6 days',now()-interval '5 days','IN_PROGRESS'
  FROM public.frt_companies WHERE workspace_id=w AND code='WASS' RETURNING id INTO req;
  IF label<>'No execution' THEN
   bank_date:=now()-CASE WHEN label='Future deadline' THEN interval '1 day' ELSE interval '4 days' END;
   PERFORM public.frt_record_bank_execution(w,req,jsonb_build_object('executedAt',
    to_char(bank_date AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'confirmationDetails','Disposable bank evidence'));
  END IF;
  IF label IN ('Partial approved','Settled approved','Closed partial legacy','Closed settled','Settled awaiting review') THEN
   amount:=CASE WHEN label IN ('Partial approved','Closed partial legacy') THEN '50.00' ELSE '100.00' END;
   snap:=public.frt_liquidation_snapshot(w,req);
   PERFORM public.frt_submit_liquidation_v2(w,req,jsonb_build_object('detailVersion',1,
    'items',jsonb_build_array(jsonb_build_object('description','Disposable receipt','receiptDate',current_date::text,'amount',amount)),
    'attachments','[]'::jsonb,'notes','Disposable fixture','submissionKey',gen_random_uuid(),
    'submissionMode','PARTIAL','expectedRevision',snap->>'revision'));
   IF label<>'Settled awaiting review' THEN PERFORM public.frt_request_action(w,req,'liquidation/approve','{}'); END IF;
   IF label='Closed settled' THEN PERFORM public.frt_request_action(w,req,'close','{}'); END IF;
  END IF;
  -- Synthetic legacy statuses only: the existing writer forbids prematurely
  -- closing a partial and rejecting a recorded release. Preserve those guards.
  IF label='Closed partial legacy' THEN
   UPDATE public.frt_requests SET status='CLOSED',closed_at=now() WHERE id=req;
  ELSIF label='Rejected legacy' THEN
   UPDATE public.frt_requests SET status='REJECTED' WHERE id=req;
  END IF;
  INSERT INTO frt_outstanding_cases VALUES(req,'QA outstanding '||label,
   label IN ('Partial approved','Unsubmitted','Future deadline','No execution','Closed partial legacy'),
   label IN ('Partial approved','Unsubmitted','Closed partial legacy'));
 END LOOP;
END $fixture$;

CREATE TEMP TABLE frt_outstanding_fingerprints AS SELECT
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(r) ORDER BY id)::text,'')) FROM public.frt_requests r) AS requests,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(l) ORDER BY id)::text,'')) FROM public.frt_liquidations l) AS liquidations,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(s) ORDER BY id)::text,'')) FROM public.frt_liquidation_submissions s) AS submissions,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(b) ORDER BY id)::text,'')) FROM public.frt_bank_executions b) AS bank,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_audit_logs a) AS audit,
 (SELECT md5(coalesce(jsonb_agg(to_jsonb(a) ORDER BY id)::text,'')) FROM public.frt_attachments a) AS attachments;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',false);
INSERT INTO frt_outstanding_before SELECT '00000000-0000-4000-8000-000000000051'::uuid,p,
 public.frt_register_page('00000000-0000-4000-8000-000000000001','WASS','QA outstanding',p)
FROM unnest(ARRAY[1,5,100]) p;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000052',false);
INSERT INTO frt_outstanding_before SELECT '00000000-0000-4000-8000-000000000052'::uuid,p,
 public.frt_register_page('00000000-0000-4000-8000-000000000001','WASS','QA outstanding',p)
FROM unnest(ARRAY[1,5,100]) p;
RESET ROLE;
