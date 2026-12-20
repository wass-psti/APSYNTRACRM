\set ON_ERROR_STOP on

-- This test follows the existing disposable 63-revision fixture and the
-- currently installed draft validator. No real accounts or operational data.
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE TABLE public.workspaces(id uuid PRIMARY KEY);
INSERT INTO public.workspaces VALUES ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
CREATE OR REPLACE FUNCTION public.current_workspace_id(p_actor uuid) RETURNS uuid LANGUAGE sql STABLE SET search_path=''
AS $$ SELECT CASE WHEN p_actor IS NULL THEN NULL ELSE current_setting('fixture.workspace')::uuid END $$;
CREATE FUNCTION private.tl03_can_manage(uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path=''
AS $$ SELECT auth.uid()='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;
\ir ../../supabase/migrations/20261220123602_tradelink_esi_payment_bank_accounts.sql

SELECT set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',false);
SELECT set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
SET ROLE authenticated;
DO $reader$
DECLARE b constant uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
BEGIN
 IF public.tl05_payment_banks(b,'watchdog-sales','PHP','list')<>'[]'::jsonb THEN RAISE EXCEPTION 'Expected empty list'; END IF;
 BEGIN
  PERFORM public.tl05_payment_banks(b,'watchdog-sales','PHP','create','{}'::jsonb);
  RAISE EXCEPTION 'Reader was able to configure accounts';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  PERFORM account_number FROM private.tradelink_payment_bank_accounts;
  RAISE EXCEPTION 'Reader was able to read the private directory directly';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END;
$reader$;
RESET ROLE;

SELECT set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
SET ROLE authenticated;
DO $manager$
DECLARE b constant uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'; options jsonb; account jsonb;
 fields jsonb:='{"bank":"Fixture Bank","accountName":"Synthetic Holder","accountNumber":"QA-9000","accountType":"Savings","branchCode":"QA","swiftCode":"TESTPH00"}';
BEGIN
 account:=public.tl05_payment_banks(b,'watchdog-sales','PHP','create',fields);
 PERFORM set_config('fixture.bank_id',account->>'id',false);
 account:=public.tl05_payment_banks(b,'watchdog-sales','PHP','create',fields||'{"accountNumber":"QA-9001"}');
 PERFORM set_config('fixture.bank2_id',account->>'id',false);
 account:=public.tl05_payment_banks(b,'watchdog-sales','USD','create',fields);
 PERFORM set_config('fixture.usd_bank_id',account->>'id',false);
 options:=public.tl05_payment_banks(b,'watchdog-sales','PHP','list');
 IF jsonb_array_length(options)<>2 OR EXISTS(SELECT 1 FROM jsonb_array_elements(options) item WHERE item ? 'accountNumber') THEN
  RAISE EXCEPTION 'Multiple accounts or masking failed'; END IF;
 IF public.tl05_payment_banks(b,'plc-systems','PHP','list')<>'[]'::jsonb THEN RAISE EXCEPTION 'Wrong issuer result'; END IF;
 PERFORM set_config('fixture.workspace','00000000-0000-4000-8000-000000000002',false);
 IF public.tl05_payment_banks(b,'watchdog-sales','PHP','list')<>'[]'::jsonb THEN RAISE EXCEPTION 'Wrong workspace result'; END IF;
 PERFORM set_config('fixture.workspace','00000000-0000-4000-8000-000000000001',false);
END;
$manager$;

RESET ROLE;
DO $invoice$
DECLARE
 b constant uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 w constant uuid:='00000000-0000-4000-8000-000000000001';
 invoice constant uuid:='d0000000-0000-4000-8000-000000000003';
 actor constant uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 base jsonb:='{"documentType":"esi","documentNumber":"ESI-BANK-FIXTURE","vendorId":"watchdog-sales","currency":"PHP"}';
 payload jsonb:=base||jsonb_build_object('paymentBankAccountId',current_setting('fixture.bank_id'));
 prior jsonb;
BEGIN
 PERFORM private.tl03_validate_draft(payload);
 BEGIN
  PERFORM private.tl03_validate_draft(payload||'{"documentType":"payment"}');
  RAISE EXCEPTION 'Bank selection leaked to non-invoice validator';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 INSERT INTO public.tradelink_documents (id,board_id,workspace_id,board_item_id,document_type,document_number,
  workflow_state,revision,content,created_by,updated_by,created_at,updated_at)
 VALUES (invoice,b,w,gen_random_uuid(),'esi','ESI-BANK-FIXTURE','draft',1,payload,actor,actor,now(),now());
 SELECT render_snapshot->'paymentBank' INTO prior FROM private.tradelink_document_render_snapshots
 WHERE document_id=invoice AND revision=1;
 IF prior->>'accountNumber' IS DISTINCT FROM 'QA-9000' OR prior->>'swiftCode' IS DISTINCT FROM 'TESTPH00' THEN
  RAISE EXCEPTION 'Invoice not bound to complete payment instructions'; END IF;

 BEGIN
  UPDATE public.tradelink_documents SET revision=2,content=base||jsonb_build_object('paymentBankAccountId',current_setting('fixture.usd_bank_id'))
  WHERE id=invoice;
  RAISE EXCEPTION 'Cross-currency selection was accepted';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 PERFORM public.tl05_payment_banks(b,'watchdog-sales','PHP','retire',NULL,current_setting('fixture.bank_id')::uuid);
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(public.tl05_payment_banks(b,'watchdog-sales','PHP','list')) bank_option
  WHERE bank_option->>'id'=current_setting('fixture.bank_id')) THEN
  RAISE EXCEPTION 'Retired bank still available to a new invoice'; END IF;
 UPDATE public.tradelink_documents SET revision=2,content=payload||'{"remarks":"Unrelated revision edit"}' WHERE id=invoice;
 IF (SELECT render_snapshot->'paymentBank' FROM private.tradelink_document_render_snapshots WHERE document_id=invoice AND revision=2)
  IS DISTINCT FROM prior THEN RAISE EXCEPTION 'Retirement rewrote the captured details'; END IF;
 UPDATE public.tradelink_documents SET revision=3,content=base||jsonb_build_object('paymentBankAccountId',current_setting('fixture.bank2_id'))
 WHERE id=invoice;
 IF (SELECT render_snapshot->'paymentBank'->>'accountNumber' FROM private.tradelink_document_render_snapshots WHERE document_id=invoice AND revision=3)
  IS DISTINCT FROM 'QA-9001' THEN RAISE EXCEPTION 'New revision did not capture the newly selected bank'; END IF;
 IF (SELECT render_snapshot->'paymentBank' FROM private.tradelink_document_render_snapshots WHERE document_id=invoice AND revision=1)
  IS DISTINCT FROM prior THEN RAISE EXCEPTION 'New selection changed an earlier revision'; END IF;
 BEGIN
  UPDATE public.tradelink_documents SET revision=4,content=base WHERE id=invoice;
  RAISE EXCEPTION 'Older client removed the bank silently';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL; END;
 UPDATE public.tradelink_documents SET revision=4,content=base||'{"paymentBankAccountId":null}' WHERE id=invoice;
 IF EXISTS (SELECT 1 FROM private.tradelink_document_render_snapshots
 WHERE document_id=invoice AND revision=4 AND render_snapshot ? 'paymentBank') THEN
  RAISE EXCEPTION 'Explicit removal did not clear new revision'; END IF;
END;
$invoice$;
\echo PASS: Payment account configuration, masking, currency/issuer scoping and revision retention.
