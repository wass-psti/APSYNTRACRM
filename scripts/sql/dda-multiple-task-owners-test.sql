-- Runs after the existing task-management upgrade test, in disposable PostgreSQL only.
\set ON_ERROR_STOP on
\ir ../../supabase/migration-candidates/dda-multiple-task-owners.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);
do $multi$
declare
 w uuid:='00000000-0000-4000-8000-000000000001';
 a uuid:='00000000-0000-4000-8000-000000000011';
 b uuid:='00000000-0000-4000-8000-000000000012';
 aid uuid:=gen_random_uuid();
 v bigint;
 r jsonb;
 data jsonb;
 row_data jsonb;
begin
 r:=public.dda_snapshot_v1(w);
 assert (r->>'multiTaskOwnersEnabled')::boolean;
 assert not exists(select 1 from jsonb_array_elements(r->'records') p where jsonb_typeof(p->'ownerIds') is distinct from 'array');
 v:=(r->>'revision')::bigint;
 data:=jsonb_build_object('id',aid,'personId',a,'departmentId',(select p->>'departmentId' from jsonb_array_elements(r->'directory'->'people') p where p->>'id'=a::text),'date','2026-12-10','title','Multiple owners fixture','details','','status','Pending','categoryId',null);
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerIds',jsonb_build_array(b,a),'dueDate','2026-12-12'));
 assert r->>'acknowledgedRevision'=(v+1)::text;
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data->'ownerIds'=jsonb_build_array(a,b) and row_data->>'ownerId'=a::text;
 v:=v+1;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerId',a,'status','In Progress'));
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data->'ownerIds'=jsonb_build_array(a,b) and row_data->>'dueDate'='2026-12-12';
 v:=v+1;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerIds',jsonb_build_array(a,a)));
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerIds',jsonb_build_array(a,'00000000-0000-4000-8000-000000000021')));
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v-1,'save-activity',data||'{"ownerIds":[]}');
 assert r ? 'rejectedRequestId' and (r->>'revision')::bigint=v;
 perform set_config('request.jwt.claim.sub',b::text,false);
 perform set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);
 r:=public.dda_snapshot_v1(w);
 assert r->'records' @> jsonb_build_array(jsonb_build_object('id',aid,'ownerIds',jsonb_build_array(a,b)));
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||jsonb_build_object('ownerIds',jsonb_build_array(b)));
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data->'ownerIds'=jsonb_build_array(b) and row_data->>'personId'=a::text;
 assert row_data->'assignmentHistory'->0 @> jsonb_build_object('fromOwnerIds',jsonb_build_array(a,b),'toOwnerIds',jsonb_build_array(b));
 v:=v+1;
 r:=public.dda_submit_v1(w,gen_random_uuid(),v,'save-activity',data||'{"ownerIds":[]}');
 select p into row_data from jsonb_array_elements(r->'records') p where p->>'id'=aid::text;
 assert row_data->'ownerIds'='[]'::jsonb and row_data->'ownerId'='null'::jsonb;
 assert row_data->'assignmentHistory'->1 @> jsonb_build_object('fromOwnerIds',jsonb_build_array(b),'toOwnerIds',jsonb_build_array(a));
 raise notice 'PASS: multi-owner create, legacy edit, cross-account persistence, validation, stale revision, assignment history and fallback';
end $multi$;
reset role;
