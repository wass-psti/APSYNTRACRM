-- Disposable-only fixture, appended after the existing lifecycle tests.
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,status text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,PRIMARY KEY(workspace_id,user_id));
INSERT INTO public.workspaces(id) VALUES('00000000-0000-4000-8000-000000000050');
INSERT INTO auth.users(id) VALUES
 ('00000000-0000-4000-8000-000000000051'),
 ('00000000-0000-4000-8000-000000000052'),
 ('00000000-0000-4000-8000-000000000053'),
 ('00000000-0000-4000-8000-000000000054');
INSERT INTO public.profiles VALUES
 ('00000000-0000-4000-8000-000000000051','  Signed Finance  ','active'),
 ('00000000-0000-4000-8000-000000000052','Signed Requestor','active'),
 ('00000000-0000-4000-8000-000000000053','Inactive historical actor','inactive'),
 ('00000000-0000-4000-8000-000000000054','Foreign private name','active');
INSERT INTO public.workspace_members VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000051',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000052',true),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000053',false),
 ('00000000-0000-4000-8000-000000000050','00000000-0000-4000-8000-000000000054',true);
INSERT INTO public.frt_memberships(workspace_id,user_id,role,enabled,status) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000051','FINANCE_MANAGER',true,'active'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000052','REQUESTOR',true,'active'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000053','REQUESTOR',false,'active'),
 ('00000000-0000-4000-8000-000000000050','00000000-0000-4000-8000-000000000054','REQUESTOR',true,'active');
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 SELECT '00000000-0000-4000-8000-000000000055',workspace_id,id,'00000000-0000-4000-8000-000000000052',
 'DV-ACTOR-NAMES-QA','Signed actor names QA','IT','OPEX',current_date,'Disposable fixture',100
 FROM public.frt_companies WHERE workspace_id='00000000-0000-4000-8000-000000000001' AND code='WASS';
-- Foreign and inactive actor references are synthetic historical rows only.
INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details,created_at)
 SELECT '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000055',
 CASE n%5
 WHEN 0 THEN '00000000-0000-4000-8000-000000000051'::uuid
 WHEN 1 THEN '00000000-0000-4000-8000-000000000052'::uuid
 WHEN 2 THEN '00000000-0000-4000-8000-000000000053'::uuid
 WHEN 3 THEN '00000000-0000-4000-8000-000000000054'::uuid ELSE NULL END,
 'REQUEST_CREATED',jsonb_build_object('voucher','DV-ACTOR-NAMES-QA','reason',n),
 '2026-12-30 00:00:00+00'::timestamptz + n*interval '1 second'
 FROM generate_series(1,55) n;
INSERT INTO public.frt_comments(workspace_id,fund_request_id,user_id,body,created_at) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000055','00000000-0000-4000-8000-000000000052','Peer comment','2026-12-30 00:01:00Z'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000055','00000000-0000-4000-8000-000000000053','Historical comment','2026-12-30 00:02:00Z');
CREATE TEMP TABLE actor_names_before (kind text,offset_rows int,receipt jsonb);
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',false);
INSERT INTO actor_names_before
SELECT 'audit',o,public.frt_reference_read('00000000-0000-4000-8000-000000000001','audit','WASS','00000000-0000-4000-8000-000000000055',50,o)
FROM unnest(ARRAY[0,50]) o;
INSERT INTO actor_names_before VALUES
 ('comments',0,public.frt_reference_read('00000000-0000-4000-8000-000000000001','comments',NULL,'00000000-0000-4000-8000-000000000055',50)),
 ('attachments',0,public.frt_reference_read('00000000-0000-4000-8000-000000000001','attachments','WASS','00000000-0000-4000-8000-000000000055',50)),
 ('attachment_counts',0,public.frt_reference_read('00000000-0000-4000-8000-000000000001','attachment_counts','WASS','00000000-0000-4000-8000-000000000055',50));
CREATE TEMP TABLE actor_names_data_before AS SELECT
 (SELECT md5(jsonb_agg(to_jsonb(a) ORDER BY id)::text) FROM public.frt_audit_logs a) audit,
 (SELECT md5(jsonb_agg(to_jsonb(c) ORDER BY id)::text) FROM public.frt_comments c) comments,
 (SELECT md5(jsonb_agg(to_jsonb(r) ORDER BY id)::text) FROM public.frt_requests r) requests;
