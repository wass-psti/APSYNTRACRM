-- Disposable-only PostgreSQL capacity fixture. Real production is never contacted.
-- Half owned by the signed ordinary Requestor, half by the signed Finance actor.
INSERT INTO public.frt_requests(workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,
 date_needed,description,total_amount,status,finance_approved_at,liquidation_status,created_at)
SELECT c.workspace_id,c.id,
 CASE WHEN n%2=0 THEN '00000000-0000-4000-8000-000000000052'::uuid ELSE '00000000-0000-4000-8000-000000000051'::uuid END,
 'QA-OUTSTANDING-BENCHMARK-'||n,'QA benchmark outstanding '||n,'IT','OPEX',current_date,'Disposable benchmark',
 100,'DONE',now()-interval '5 days','APPROVED',now()-n*interval '1 second'
FROM public.frt_companies c CROSS JOIN generate_series(1,10000) n
WHERE c.workspace_id='00000000-0000-4000-8000-000000000001' AND c.code='WASS';
INSERT INTO public.frt_liquidations(workspace_id,fund_request_id,submitted_by,submitted_at,total_spent)
SELECT workspace_id,id,requestor_id,now(),50.00 FROM public.frt_requests
WHERE title LIKE 'QA benchmark outstanding %';
ANALYZE public.frt_requests;
ANALYZE public.frt_liquidations;
