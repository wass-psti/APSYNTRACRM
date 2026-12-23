-- Add only missing tables to the existing disposable voucher fixture.
CREATE TABLE public.frt_comments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,fund_request_id uuid NOT NULL,user_id uuid NOT NULL,
 body text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.frt_attachments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,fund_request_id uuid NOT NULL,uploaded_by uuid NOT NULL,
 object_path text NOT NULL,file_name text NOT NULL,mime_type text NOT NULL,
 file_size bigint NOT NULL,category text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
-- Minimal test double of the existing production safe company list.
CREATE FUNCTION public.frt_board_list_safe(p_workspace_id uuid,p_company text,p_search text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
 AS $fn$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',q.id)),'[]'::jsonb)
 FROM (SELECT r.id FROM public.frt_requests r JOIN public.frt_companies c
  ON c.id=r.company_id AND c.workspace_id=r.workspace_id
  WHERE r.workspace_id=p_workspace_id AND c.code=p_company AND r.archived_at IS NULL
  AND private.frt_current_role(p_workspace_id) IS NOT NULL
  ORDER BY r.created_at DESC,r.id DESC LIMIT 100) q
 $fn$;
ALTER TABLE public.frt_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frt_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.frt_attachments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.frt_comments,public.frt_audit_logs,public.frt_attachments FROM PUBLIC,anon,authenticated;
INSERT INTO public.frt_memberships(workspace_id,user_id,role,display_name)
 VALUES('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','GENERAL_MANAGER','Fixture');
INSERT INTO public.workspaces(id) VALUES('00000000-0000-4000-8000-000000000003');
INSERT INTO auth.users(id) VALUES('00000000-0000-4000-8000-000000000004');
INSERT INTO public.frt_companies(workspace_id,code,name,display_order)
 VALUES('00000000-0000-4000-8000-000000000003','WASS','Foreign',1);
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount,recipient_account)
 SELECT '00000000-0000-4000-8000-000000000011',c.workspace_id,c.id,
 '00000000-0000-4000-8000-000000000002','DV-1','Fixture','Ops','Bank',current_date,'Fixture',10,'PRIVATE-ACCOUNT'
 FROM public.frt_companies c WHERE c.workspace_id='00000000-0000-4000-8000-000000000001' AND c.code='WASS';
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 SELECT '00000000-0000-4000-8000-000000000012',c.workspace_id,c.id,
 '00000000-0000-4000-8000-000000000004','DV-2','Foreign','Ops','Bank',current_date,'Foreign',10
 FROM public.frt_companies c WHERE c.workspace_id='00000000-0000-4000-8000-000000000003' AND c.code='WASS';
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 SELECT '00000000-0000-4000-8000-000000000013',c.workspace_id,c.id,
 '00000000-0000-4000-8000-000000000002','DV-WAO','WAO Fixture','Ops','Bank',current_date,'WAO Fixture',10
 FROM public.frt_companies c WHERE c.workspace_id='00000000-0000-4000-8000-000000000001' AND c.code='WAO';
INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
 SELECT '00000000-0000-4000-8000-000000000014',c.workspace_id,c.id,
 '00000000-0000-4000-8000-000000000002','DV-PSTI','PSTI Fixture','Ops','Bank',current_date,'PSTI Fixture',10
 FROM public.frt_companies c WHERE c.workspace_id='00000000-0000-4000-8000-000000000001' AND c.code='PSTI';
INSERT INTO public.frt_comments(workspace_id,fund_request_id,user_id,body,created_at) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002','first','2026-12-11 00:00:00Z'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002','second','2026-12-11 00:01:00Z');
INSERT INTO public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002','REQUEST_CREATED',
 '{"voucher":"DV-1","recipientAccount":"PRIVATE-ACCOUNT","reason":"Fixture"}');
INSERT INTO public.frt_attachments(workspace_id,fund_request_id,uploaded_by,object_path,file_name,mime_type,file_size,category,created_at) VALUES
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002',
 '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000099.pdf','receipt.pdf','application/pdf',12,'supporting_document','2026-12-11 00:01:00Z'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000002',
 '00000000-0000-4000-8000-000000000003/foreign.pdf','unavailable.pdf','application/pdf',12,'supporting_document','2026-12-11 00:00:00Z'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000002',
 '00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000013/00000000-0000-4000-8000-000000000098.pdf','wao-receipt.pdf','application/pdf',13,'supporting_document','2026-12-11 00:02:00Z');
INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES
 ('frt-attachments','00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000011/00000000-0000-4000-8000-000000000099.pdf','00000000-0000-4000-8000-000000000002','{"size":12}'),
 ('frt-attachments','00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000013/00000000-0000-4000-8000-000000000098.pdf','00000000-0000-4000-8000-000000000002','{"size":13}');
