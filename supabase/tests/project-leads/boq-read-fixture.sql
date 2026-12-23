INSERT INTO project_leads.currencies(id,code,name,"updatedAt") VALUES(gen_random_uuid(),'PHP','Philippine peso',now()),(gen_random_uuid(),'USD','US dollar',now()),(gen_random_uuid(),'EUR','Euro',now()),(gen_random_uuid(),'SGD','Singapore dollar',now()) ON CONFLICT(code) DO NOTHING;
INSERT INTO project_leads.units(id,code,label,"updatedAt") VALUES('87000000-0000-4000-8000-000000000001','boq-fixture','BOQ fixture unit',now());
INSERT INTO project_leads.fx_rates(id,"fromCurrencyCode","toCurrencyCode",rate,"effectiveDate","updatedAt")
 VALUES(gen_random_uuid(),'USD','PHP',56,current_date-1,now()),(gen_random_uuid(),'USD','PHP',99,current_date+1,now());
INSERT INTO project_leads.leads(id,"leadNo",name,"stageId","clientId","quoteCurrencyCode","updatedAt") VALUES
('87000000-0000-4000-8000-000000000002','BOQ-READ-1','BOQ populated','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now()),
('87000000-0000-4000-8000-000000000003','BOQ-READ-2','BOQ empty','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','PHP',now());
INSERT INTO project_leads.boq_lines(id,"leadId",position,description,quantity,"unitId","buyingPrice","buyingCurrencyCode","updatedAt","archivedAt")
SELECT ('87100000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'87000000-0000-4000-8000-000000000002',i,descr,qty,'87000000-0000-4000-8000-000000000001',price,currency,now(),CASE WHEN i=6 THEN now() END
FROM (VALUES(1,'Local',2,100::numeric,'PHP'),(2,'Imported',1,10,'USD'),(3,'Free',1,0,'PHP'),(4,'Pending',1,NULL,'PHP'),(5,'Missing FX',1,1,'EUR'),(6,'Archived',1,500,'PHP')) x(i,descr,qty,price,currency);
-- Immutable stored snapshot: differs from present-day calculation intentionally.
INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt") VALUES
('87000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','boq.revision','boq_revision','87000000-0000-4000-8000-000000000002',
'{"version":1,"currencyCode":"PHP","markupPct":"20","calculatedAt":"2026-12-01T00:00:00Z","staleDays":90,"operation":"create","lines":[{"id":"87100000-0000-4000-8000-000000000001","version":1,"position":1,"description":"Previous local","quantity":"2","unit":{"id":"87000000-0000-4000-8000-000000000001","code":"boq-fixture","label":"BOQ fixture unit"},"buyingPrice":"100","buyingCurrencyCode":"PHP","priceRecordedAt":"2026-12-01T00:00:00Z","stalePrice":false,"pricingState":"PRICED","sellingUnitPrice":"120","sellingTotal":"240.00","costTotal":"200","marginTotal":"40","marginPct":"16.666666666666666667"}],"totals":{"sellingTotal":"240.00","costTotal":"200.00","marginTotal":"40.00","marginPct":"16.67","pending":0,"missingFx":0,"priced":1,"ready":true}}',now());
