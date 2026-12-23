-- Disposable synthetic data only. Do not run against production.
INSERT INTO public.fixture_access VALUES
 ('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001',true),
 ('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002',true),
 ('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',false);
INSERT INTO public.workspace_members SELECT workspace_id,user_id,true FROM public.fixture_access;
INSERT INTO public.order_intake_legacy_orders(id,workspace_id,source_key,payload)
SELECT ('20000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid,'00000000-0000-4000-8000-000000000001',
 'fixture-'||i,jsonb_build_object('identity',jsonb_build_object('key','fixture-'||i),
 'provenance',jsonb_build_object('boardId','3670228015'),'sourceStatus','Working on it',
 'sourceArchiveState',NULL,'sourceFiscalYear',2026,'financialBasis','legacy_source_vat_unverified',
 'values',jsonb_build_object('poNumber','TEST-'||i,'poAmount','1.00900000000000000002',
 'currency',CASE WHEN i=1 THEN NULL WHEN i=2 THEN 'USD' ELSE 'PHP' END,
 'grossProfit','-0.0001','procurementExpenses',NULL,'notes','Original'))
FROM generate_series(1,909) i;
INSERT INTO public.order_intake_orders(workspace_id,po_number,client_name,po_date,date_received,delivery_date,currency,po_amount,vat_rate,vat_exclusive_amount,vat_amount,procurement_expenses,gross_profit,status,company,industry,fiscal_year)
VALUES ('00000000-0000-4000-8000-000000000001','NATIVE-TEST','Fixture','2026-01-01','2026-01-02','2026-01-03','PHP',112,12,100,12,5,95,'Processed','Fixture','Fixture',2026);
CREATE TEMP TABLE source_fingerprint AS SELECT md5(string_agg(id::text||':'||md5(payload::text),',' ORDER BY id)) AS fingerprint FROM public.order_intake_legacy_orders;
SET ROLE authenticated;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000001"}',false);
DO $$
DECLARE r public.order_intake_operational_registry%ROWTYPE;
 oid uuid:='20000000-0000-4000-8000-000000000001';
BEGIN
 SELECT * INTO r FROM public.order_intake_operational_registry WHERE id=oid;
 IF r.revision<>1 OR r.currency IS NOT NULL OR r.po_amount<>'1.00900000000000000002' OR NOT r.historical_details_editable THEN RAISE EXCEPTION 'Initial historical contract mismatch'; END IF;
 r:=public.order_intake_legacy_update_details(oid,1,'{"currency":"USD","date_received":"2025-12-31","po_amount":"2.00100000000000000003","notes":null,"procurement_expenses":"0.00"}');
 IF r.revision<>2 OR r.currency<>'USD' OR r.po_amount<>'2.00100000000000000003' OR r.notes IS NOT NULL OR r.procurement_expenses<>'0.00' OR r.gross_profit<>'-0.0001' OR r.fiscal_year<>2025 OR r.financial_basis<>'legacy_source_vat_unverified' THEN RAISE EXCEPTION 'Historical correction mismatch'; END IF;
 BEGIN
  PERFORM public.order_intake_legacy_change(oid,1,'status','Delayed');
  RAISE EXCEPTION 'Stale lifecycle mutation accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 r:=public.order_intake_legacy_change(oid,2,'status','Delayed');
 IF r.revision<>3 OR r.status<>'Delayed' OR r.currency<>'USD' OR r.notes IS NOT NULL THEN RAISE EXCEPTION 'Status lost detail overrides'; END IF;
 BEGIN
  PERFORM public.order_intake_legacy_update_details(oid,2,'{"notes":"stale"}');
  RAISE EXCEPTION 'Stale detail accepted';
 EXCEPTION WHEN serialization_failure THEN NULL; END;
 r:=public.order_intake_legacy_update_details(oid,3,'{"currency":"USD"}');
 IF r.revision<>3 THEN RAISE EXCEPTION 'No-op changed revision'; END IF;
 BEGIN
  PERFORM public.order_intake_legacy_update_details(oid,3,'{"po_number":"changed"}');
  RAISE EXCEPTION 'Source identity changed';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 BEGIN
  PERFORM public.order_intake_legacy_update_details(oid,3,'{"po_amount":12.3}');
  RAISE EXCEPTION 'Lossy numeric accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.order_intake_legacy_change(oid,3,'archive');
 BEGIN
  PERFORM public.order_intake_legacy_update_details(oid,4,'{"notes":"archived edit"}');
  RAISE EXCEPTION 'Archived edit accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 r:=public.order_intake_legacy_change(oid,4,'restore');
 IF r.revision<>5 OR r.archived OR r.currency<>'USD' OR r.notes IS NOT NULL OR r.source_status<>'Working on it' THEN RAISE EXCEPTION 'Restore lost source or corrections'; END IF;
 IF (SELECT count(*) FROM public.order_intake_lifecycle_events WHERE order_id=oid)<>4 THEN RAISE EXCEPTION 'Audit mismatch'; END IF;
 IF (SELECT count(*) FROM public.order_intake_operational_registry)<>910 THEN RAISE EXCEPTION 'Registry duplication'; END IF;
 IF (SELECT sum(po_amount::numeric) FROM public.order_intake_operational_registry WHERE record_kind='legacy' AND currency='USD')<>3.01000000000000000005 THEN RAISE EXCEPTION 'Exact currency subtotal mismatch'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.order_intake_operational_registry WHERE record_kind='native' AND po_amount='112.00' AND NOT historical_details_editable AND revision=1) THEN RAISE EXCEPTION 'Native changed'; END IF;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000002"}',false);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.order_intake_operational_registry) THEN RAISE EXCEPTION 'Foreign workspace read'; END IF;
 BEGIN
  PERFORM public.order_intake_legacy_update_details('20000000-0000-4000-8000-000000000001',5,'{"notes":"foreign"}');
  RAISE EXCEPTION 'Foreign workspace edit accepted';
 EXCEPTION WHEN no_data_found THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claims','{"sub":"10000000-0000-4000-8000-000000000003"}',false);
DO $$ BEGIN
 BEGIN
  PERFORM public.order_intake_legacy_update_details('20000000-0000-4000-8000-000000000001',5,'{"notes":"denied"}');
  RAISE EXCEPTION 'Existing mutation authority bypassed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.order_intake_legacy_orders)<>909 OR
 (SELECT md5(string_agg(id::text||':'||md5(payload::text),',' ORDER BY id)) FROM public.order_intake_legacy_orders) IS DISTINCT FROM (SELECT fingerprint FROM source_fingerprint)
 THEN RAISE EXCEPTION 'Original payload changed'; END IF;
 IF has_table_privilege('authenticated','public.order_intake_legacy_orders','UPDATE') OR has_function_privilege('anon','public.order_intake_legacy_update_details(uuid,integer,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Authority expanded'; END IF;
END $$;
