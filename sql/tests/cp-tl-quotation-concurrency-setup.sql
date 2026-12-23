\set ON_ERROR_STOP on
BEGIN;
DO $setup$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 creator uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 gm uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 accounts uuid[]:=ARRAY['eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'::uuid,'ffffffff-ffff-4fff-8fff-ffffffffffff'::uuid,'12121212-1212-4212-8212-121212121212'::uuid,gm];
 sessions uuid[]:=ARRAY['5c100002-0000-4000-8000-000000000001'::uuid,'5c100002-0000-4000-8000-000000000002'::uuid,'5c100002-0000-4000-8000-000000000003'::uuid,'5c100002-0000-4000-8000-000000000004'::uuid];
 stages text[]:=ARRAY['sales-head','rd-head','ifab-head','gm'];
 doc uuid; i int; j int; payload jsonb; receipt jsonb;
BEGIN
 INSERT INTO private.tradelink_quotation_approver_config VALUES(board,accounts[1],accounts[2],accounts[3],accounts[4]);
 FOR i IN 1..4 LOOP
  INSERT INTO auth.sessions(id,user_id) VALUES(sessions[i],accounts[i]);
  INSERT INTO public.work_board_members(board_id,user_id,role) VALUES(board,accounts[i],'viewer') ON CONFLICT DO NOTHING;
 END LOOP;
 FOR j IN 1..4 LOOP
  doc:=('5c100001-0000-4000-8000-'||lpad(j::text,12,'0'))::uuid;
  PERFORM set_config('request.jwt.claim.sub',creator::text,true);
  PERFORM set_config('request.jwt.claim.session_id','22222222-2222-4222-8222-222222222222',true);
  payload:=jsonb_build_object('documentType','quotation','documentNumber','','date','2026-11-19',
   'vendorId','watchdog-sales','templateId','watchdog-sales-reference-v1','customerName','CP01C concurrent synthetic quotation',
   'customerEmail','buyer@example.test','validity','30 days','deliveryCommitment','Within 14 days','paymentTerms','Net 30',
   'quoteStatus','Working on it','currency','PHP','items',jsonb_build_array(jsonb_build_object(
   'id','cp01c-race-line','kind','item','description','Synthetic item','quantity',1,'unitPrice',1000000)));
  SET LOCAL ROLE authenticated;
  receipt:=public.tl03_document_create(board,doc,payload,'for-approval');
  RESET ROLE;
  IF receipt->>'state'<>'for-approval' THEN RAISE EXCEPTION 'Race setup not pending'; END IF;
  IF j IN (2,3) THEN
   FOR i IN 1..3 LOOP
    PERFORM set_config('request.jwt.claim.sub',accounts[i]::text,true);
    PERFORM set_config('request.jwt.claim.session_id',sessions[i]::text,true);
    SET LOCAL ROLE authenticated;
    receipt:=public.tl03_record_review_stage(board,doc,1,stages[i]);
    RESET ROLE;
    IF receipt->>'state'<>'for-approval' THEN RAISE EXCEPTION 'Race setup approved prematurely'; END IF;
   END LOOP;
  END IF;
 END LOOP;
END $setup$;
COMMIT;
