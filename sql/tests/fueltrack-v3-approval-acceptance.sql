-- Disposable PostgreSQL only. Exercises both M3 decisions, stale retries and atomic Board projection.
\set ON_ERROR_STOP on

do $$
declare n integer;
begin
 select count(*) into n from public.fueltrack_v3_audit_events;
 perform set_config('ft3.m3.audit_baseline',n::text,false);
 select count(*) into n from public.ft3_test_events;
 perform set_config('ft3.m3.activity_baseline',n::text,false);
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$
declare
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 r jsonb; rr jsonb;
 approve_id uuid; approve_item uuid; reject_id uuid; reject_item uuid;
begin
 r:=public.fueltrack_v3_submit(b,'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','vehicle',
  '{"plate":"GAN 8289","owner":"Person A","origin":"Office","destination":"Depot","purpose":"CP-FT-OPS-01A M3 disposable approval acceptance"}'::jsonb);
 approve_id:=(r->>'id')::uuid;approve_item:=(r->>'boardItemId')::uuid;
 if approve_id is null or approve_item is null or r->>'state'<>'submitted' then
  raise exception 'M3_APPROVAL_QA_SUBMISSION_FAILED';end if;
 r:=public.fueltrack_v3_submit(b,'ffffffff-ffff-4fff-8fff-ffffffffffff','vehicle',
  '{"plate":"GBA 8424","owner":"Person A","origin":"Office","destination":"Depot","purpose":"CP-FT-OPS-01A M3 disposable rejection acceptance"}'::jsonb);
 reject_id:=(r->>'id')::uuid;reject_item:=(r->>'boardItemId')::uuid;
 if reject_id is null or reject_item is null or r->>'state'<>'submitted' then
  raise exception 'M3_REJECTION_QA_SUBMISSION_FAILED';end if;
 perform set_config('ft3.m3.approve_request_id',approve_id::text,false);
 perform set_config('ft3.m3.approve_board_item_id',approve_item::text,false);
 perform set_config('ft3.m3.reject_request_id',reject_id::text,false);
 perform set_config('ft3.m3.reject_board_item_id',reject_item::text,false);
 if not exists(select 1 from public.work_board_items where id=approve_item and
  notes='FuelTrack v3 request: '||approve_id::text||E'\nState: submitted') or
    not exists(select 1 from public.work_board_items where id=reject_item and
  notes='FuelTrack v3 request: '||reject_id::text||E'\nState: submitted') then
  raise exception 'M3_INITIAL_BOARD_PROJECTION_FAILED';end if;
 rr:=public.fueltrack_v3_read(b,200);
 if rr->>'status' is distinct from 'VERIFIED_READ' or
  not exists(select 1 from jsonb_array_elements(rr->'rows') as rows(value)
   where value->>'id'=approve_id::text and value->>'state'='submitted') or
  not exists(select 1 from jsonb_array_elements(rr->'rows') as rows(value)
   where value->>'id'=reject_id::text and value->>'state'='submitted') then
  raise exception 'M3_REQUESTOR_INITIAL_READ_FAILED';end if;
end $$;
reset role;

-- Deliberately diverge the disposable Board projection to prove rollback on sync failure.
do $$
declare n integer;
begin
 update public.work_board_items set notes='FT3_M3_BOARD_SYNC_DIVERGENCE'
 where id=current_setting('ft3.m3.reject_board_item_id')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'M3_BOARD_DIVERGENCE_FIXTURE_FAILED';end if;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 approve_id uuid:=current_setting('ft3.m3.approve_request_id')::uuid;
 reject_id uuid:=current_setting('ft3.m3.reject_request_id')::uuid;
 approve_item uuid:=current_setting('ft3.m3.approve_board_item_id')::uuid;
 reject_item uuid:=current_setting('ft3.m3.reject_board_item_id')::uuid;
 rr jsonb; v_row jsonb; denied boolean; baseline integer;
begin
 baseline:=current_setting('ft3.m3.audit_baseline')::integer;
 rr:=public.fueltrack_v3_read(b,200);
 if rr->>'status' is distinct from 'VERIFIED_READ' or
  not exists(select 1 from jsonb_array_elements(rr->'rows') as rows(value)
   where value->>'id'=approve_id::text and value->>'state'='submitted' and (value->>'revision')::integer=1) or
  not exists(select 1 from jsonb_array_elements(rr->'rows') as rows(value)
   where value->>'id'=reject_id::text and value->>'state'='submitted' and (value->>'revision')::integer=1) then
  raise exception 'M3_ADMIN_QUEUE_READ_FAILED';end if;

 denied:=false;
 begin perform public.fueltrack_v3_decide(b,reject_id,1,'rejected','   ');
 exception when invalid_parameter_value then denied:=true;end;
 if not denied then raise exception 'M3_EMPTY_REJECTION_REASON_ALLOWED';end if;
 rr:=public.fueltrack_v3_decide(b,approve_id,1,'approved');
 if rr->>'id' is distinct from approve_id::text or rr->>'state' is distinct from 'approved' or
  (rr->>'revision')::integer is distinct from 2 then raise exception 'M3_APPROVE_FAILED';end if;
 if not exists(select 1 from public.work_board_items where id=approve_item and
  notes='FuelTrack v3 request: '||approve_id::text||E'\nState: approved') then
  raise exception 'M3_APPROVE_BOARD_SYNC_FAILED';end if;

 denied:=false;
 begin perform public.fueltrack_v3_decide(b,approve_id,1,'rejected','Stale decision retry');
 exception when serialization_failure then denied:=true;end;
 if not denied then raise exception 'M3_DUPLICATE_APPROVAL_DECISION_ALLOWED';end if;
 denied:=false;
 begin perform public.fueltrack_v3_decide(b,approve_id,2,'approved');
 exception when serialization_failure then denied:=true;end;
 if not denied then raise exception 'M3_REPEAT_APPROVAL_WITH_CURRENT_REVISION_ALLOWED';end if;

 denied:=false;
 begin perform public.fueltrack_v3_decide(b,reject_id,1,'rejected','Disposable rejection reason');
 exception when serialization_failure then denied:=true;end;
 if not denied then raise exception 'M3_BOARD_DIVERGENCE_DECISION_COMMITTED';end if;
 rr:=public.fueltrack_v3_read(b,200);
 select value into v_row from jsonb_array_elements(rr->'rows') as rows(value)
  where value->>'id'=reject_id::text;
 if v_row->>'state' is distinct from 'submitted' or (v_row->>'revision')::integer is distinct from 1 then
  raise exception 'M3_BOARD_DIVERGENCE_DID_NOT_ROLL_BACK_REQUEST';end if;
 if not exists(select 1 from public.work_board_items where id=reject_item and
  notes='FT3_M3_BOARD_SYNC_DIVERGENCE') then
  raise exception 'M3_BOARD_DIVERGENCE_WAS_NOT_PRESERVED';end if;
 rr:=public.fueltrack_v3_audit_read(b,null,200);
 if jsonb_array_length(rr->'events')<>baseline+3 then
  raise exception 'M3_FAILED_BOARD_SYNC_CREATED_AUDIT_EVENT';end if;
end $$;
reset role;

-- Restore only the disposable fixture, then execute the successful rejection.
do $$
declare n integer; rid uuid:=current_setting('ft3.m3.reject_request_id')::uuid;
begin
 update public.work_board_items set notes='FuelTrack v3 request: '||rid::text||E'\nState: submitted'
 where id=current_setting('ft3.m3.reject_board_item_id')::uuid;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'M3_BOARD_FIXTURE_RESTORE_FAILED';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false);
do $$
declare
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 approve_id uuid:=current_setting('ft3.m3.approve_request_id')::uuid;
 reject_id uuid:=current_setting('ft3.m3.reject_request_id')::uuid;
 reject_item uuid:=current_setting('ft3.m3.reject_board_item_id')::uuid;
 rr jsonb; v_row jsonb; denied boolean; baseline integer;
begin
 baseline:=current_setting('ft3.m3.audit_baseline')::integer;
 rr:=public.fueltrack_v3_decide(b,reject_id,1,'rejected','Disposable rejection acceptance reason');
 if rr->>'id' is distinct from reject_id::text or rr->>'state' is distinct from 'rejected' or
  (rr->>'revision')::integer is distinct from 2 then raise exception 'M3_REJECT_FAILED';end if;
 if not exists(select 1 from public.work_board_items where id=reject_item and
  notes='FuelTrack v3 request: '||reject_id::text||E'\nState: rejected') then
  raise exception 'M3_REJECT_BOARD_SYNC_FAILED';end if;

 denied:=false;
 begin perform public.fueltrack_v3_decide(b,reject_id,1,'approved');
 exception when serialization_failure then denied:=true;end;
 if not denied then raise exception 'M3_DUPLICATE_REJECTION_DECISION_ALLOWED';end if;
 denied:=false;
 begin perform public.fueltrack_v3_decide(b,reject_id,2,'rejected','Repeat rejection');
 exception when serialization_failure then denied:=true;end;
 if not denied then raise exception 'M3_REPEAT_REJECTION_WITH_CURRENT_REVISION_ALLOWED';end if;

 rr:=public.fueltrack_v3_read(b,200);
 select value into v_row from jsonb_array_elements(rr->'rows') as rows(value)
  where value->>'id'=approve_id::text;
 if v_row->>'state' is distinct from 'approved' or (v_row->>'revision')::integer is distinct from 2 then
  raise exception 'M3_ADMIN_APPROVAL_READBACK_FAILED';end if;
 select value into v_row from jsonb_array_elements(rr->'rows') as rows(value)
  where value->>'id'=reject_id::text;
 if v_row->>'state' is distinct from 'rejected' or (v_row->>'revision')::integer is distinct from 2 then
  raise exception 'M3_ADMIN_REJECTION_READBACK_FAILED';end if;
 if (rr->'summary'->>'approved')::integer is distinct from 1 or
    (rr->'summary'->>'rejected')::integer is distinct from 1 or
    (rr->'summary'->>'submitted')::integer is distinct from 0 then
  raise exception 'M3_ADMIN_SUMMARY_RECONCILIATION_FAILED';end if;

 rr:=public.fueltrack_v3_audit_read(b,null,200);
 if jsonb_array_length(rr->'events')<>baseline+4 or
  not exists(select 1 from jsonb_array_elements(rr->'events') as events(value)
   where value->>'request_id'=approve_id::text and value->>'event_type'='request_approve') or
  not exists(select 1 from jsonb_array_elements(rr->'events') as events(value)
   where value->>'request_id'=reject_id::text and value->>'event_type'='request_reject') then
  raise exception 'M3_IMMUTABLE_AUDIT_READBACK_FAILED';end if;
end $$;
reset role;

do $$
declare
 approve_id uuid:=current_setting('ft3.m3.approve_request_id')::uuid;
 reject_id uuid:=current_setting('ft3.m3.reject_request_id')::uuid;
 reason text; n integer; baseline integer;
begin
 baseline:=current_setting('ft3.m3.audit_baseline')::integer;
 select rejection_reason into reason from public.fueltrack_v3_requests where id=reject_id;
 if reason is distinct from 'Disposable rejection acceptance reason' then
  raise exception 'M3_REJECTION_REASON_NOT_PERSISTED';end if;
 select count(*) into n from public.fueltrack_v3_audit_events
  where request_id in (approve_id,reject_id);
 if n<>4 then raise exception 'M3_AUDIT_EVENT_CARDINALITY_FAILED';end if;
 select count(*) into n from public.fueltrack_v3_audit_events;
 if n<>baseline+4 then raise exception 'M3_AUDIT_TOTAL_RECONCILIATION_FAILED';end if;
 select count(*) into n from public.ft3_test_events;
 if n<>current_setting('ft3.m3.activity_baseline')::integer+4 then
  raise exception 'M3_ACTIVITY_EVENT_RECONCILIATION_FAILED';end if;
 begin
  update public.fueltrack_v3_audit_events set operation='tampered'
   where request_id=reject_id;
  raise exception 'M3_AUDIT_UPDATE_ALLOWED';
 exception when insufficient_privilege then null;end;
 begin
  delete from public.fueltrack_v3_audit_events where request_id=reject_id;
  raise exception 'M3_AUDIT_DELETE_ALLOWED';
 exception when insufficient_privilege then null;end;
end $$;

set role authenticated;
select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false);
do $$
declare
 b uuid:='7af78b3f-67bf-4600-9aa1-9006d19d486e';
 approve_id uuid:=current_setting('ft3.m3.approve_request_id')::uuid;
 reject_id uuid:=current_setting('ft3.m3.reject_request_id')::uuid;
 rr jsonb; v_row jsonb;
begin
 rr:=public.fueltrack_v3_read(b,200);
 select value into v_row from jsonb_array_elements(rr->'rows') as rows(value)
  where value->>'id'=approve_id::text;
 if v_row->>'state' is distinct from 'approved' or (v_row->>'revision')::integer is distinct from 2 then
  raise exception 'M3_REQUESTOR_APPROVAL_READBACK_FAILED';end if;
 select value into v_row from jsonb_array_elements(rr->'rows') as rows(value)
  where value->>'id'=reject_id::text;
 if v_row->>'state' is distinct from 'rejected' or (v_row->>'revision')::integer is distinct from 2 then
  raise exception 'M3_REQUESTOR_REJECTION_READBACK_FAILED';end if;
 if (rr->'summary'->>'approved')::integer is distinct from 1 or
    (rr->'summary'->>'rejected')::integer is distinct from 1 or
    (rr->'summary'->>'submitted')::integer is distinct from 0 then
  raise exception 'M3_REQUESTOR_SUMMARY_RECONCILIATION_FAILED';end if;
end $$;
reset role;

select 'FT3_M3_APPROVAL_ACCEPTANCE_PASS' as result;
