-- Run after existing persistence, signed RPC and concurrency fixtures.
\set ON_ERROR_STOP on
\ir ../../supabase/migration-candidates/dda-task-management.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $task$
declare
 w uuid:='00000000-0000-4000-8000-000000000001';
 a uuid:='00000000-0000-4000-8000-000000000011';
 b uuid:='00000000-0000-4000-8000-000000000012';
 aid uuid:=gen_random_uuid();
 req uuid:=gen_random_uuid();
 v bigint;
 r jsonb;
 data jsonb;
 row_data jsonb;
begin
 r:=public.dda_snapshot_v1(w);
 assert (r->>'taskManagementEnabled')::boolean;
 v:=(r->>'revision')::bigint;
 data:=jsonb_build_object('id',aid,'personId',a,'departmentId',(select p->>'departmentId' from jsonb_array_elements(r->'directory'->'people') p where p->>'id'=a::text),'date','2026-12-10','title','Task metadata fixture','details','','status','Pending','categoryId',null);
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data);
 assert r->>'acknowledgedRevision'=(v+1)::text;
 v:=v+1;
 r:=public.dda_submit_v1(w,req,v,'save-activity',data||jsonb_build_object('ownerId',b,'dueDate','2026-12-12'));
 assert r->>'acknowledgedRevision'=(v+1)::text;
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data @> (data||jsonb_build_object('ownerId',b,'dueDate','2026-12-12'));
 assert jsonb_array_length(row_data->'assignmentHistory')=1;
 assert row_data->'assignmentHistory'->0 @> jsonb_build_object('fromOwnerId',a,'toOwnerId',b);
 r:=public.dda_submit_v1(w,req,v,'save-activity',data||jsonb_build_object('ownerId',b,'dueDate','2026-12-12'));
 assert (r->>'replayed')::boolean;
 v:=v+1;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||'{"status":"In Progress"}');
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data @> jsonb_build_object('ownerId',b,'dueDate','2026-12-12','status','In Progress');
 v:=v+1;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerId','00000000-0000-4000-8000-000000000021'));
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||'{"dueDate":"2026-02-30"}');
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 perform set_config('request.jwt.claim.sub',b::text,false);
 perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
 r:=public.dda_snapshot_v1(w);
 assert r->'records' @> jsonb_build_array(jsonb_build_object('id',aid,'ownerId',b,'dueDate','2026-12-12'));
 r:=public.dda_submit_v1(w,gen_random_uuid(),v-1,'save-activity',data||'{"ownerId":null}');
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||'{"ownerId":null,"dueDate":null,"status":"Completed"}');
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data @> jsonb_build_object('ownerId',null,'dueDate',null,'personId',a,'status','Completed');
 assert jsonb_array_length(row_data->'assignmentHistory')=2;
 raise notice 'PASS: owner reassignment, history, optional due date, legacy writes, replay, invalid inputs, two signed-role fixtures and stale revision rejection';
end $task$;
reset role;
