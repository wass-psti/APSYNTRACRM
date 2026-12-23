-- Run after the core persistence fixture in the same disposable database.
\set ON_ERROR_STOP on
\ir ../../supabase/migration-candidates/intracom-core-read.sql
do $test$
declare
 w uuid:='00000000-0000-4000-8000-000000000001';
 sales uuid:='00000000-0000-4000-8000-000000000011';
 eng uuid:='00000000-0000-4000-8000-000000000012';
 allowed text[]:=array['SALES','ENG'];
 result jsonb; first_page jsonb; page2 jsonb; detail jsonb;
 issue_id uuid; hr_id uuid; hidden_thread uuid; hidden_reply uuid;
 total bigint; expected bigint; today date:=(now() at time zone 'Asia/Manila')::date;
begin
 assert not has_function_privilege('authenticated','intracom.list_threads(uuid,uuid,text[],jsonb,integer,jsonb)','execute');
 result:=intracom.read_directory(w,sales,allowed);
 assert jsonb_array_length(result->'departments')=2;
 assert jsonb_array_length(result->'people')=3;
 assert result->'actor'->>'id'=sales::text;
 assert not (result->>'officeAvailable')::boolean;
 assert not exists(select 1 from jsonb_array_elements(result->'people') p where p->>'departmentId'='HR');
 select id into issue_id from intracom.thread where title='Fixture issue';
 select id into hr_id from intracom.thread where title='Private fixture';
 result:=intracom.list_threads(w,sales,allowed,'{"query":"Private fixture"}');
 assert jsonb_array_length(result->'items')=0;
 result:=intracom.list_threads(w,sales,allowed,'{"query":"site details","sort":"relevance"}');
 assert jsonb_array_length(result->'items')=1;
 assert result->'items'->0->'match'->>'label'='Reply';
 assert result->'items'->0->>'id'=issue_id::text;
 result:=intracom.list_threads(w,sales,allowed,'{"query":"second resolution"}');
 assert result->'items'->0->'match'->>'label'='Resolution';
 result:=intracom.list_threads(w,sales,array[]::text[]);
 assert jsonb_array_length(result->'items')=0;
 first_page:=intracom.list_threads(w,sales,allowed,'{}',1);
 assert jsonb_array_length(first_page->'items')=1 and first_page->>'nextCursor' is not null;
 page2:=intracom.list_threads(w,sales,allowed,'{}',1,first_page->'nextCursor');
 assert jsonb_array_length(page2->'items')=1;
 assert first_page->'items'->0->>'id'<>page2->'items'->0->>'id';
 detail:=intracom.read_thread(w,sales,allowed,issue_id);
 assert detail->'thread'->>'status'='Closed';
 assert jsonb_array_length(detail->'replies')=2;
 assert jsonb_array_length(detail->'resolutions')=2;
 assert (detail->>'revisionCount')::integer=1;
 assert not (detail->'events'->0?'before_state');
 begin
   perform intracom.read_thread(w,sales,allowed,hr_id);
   raise exception 'Restricted thread returned outside supplied scope';
 exception when no_data_found then null; end;

 result:=intracom.submit(w,sales,gen_random_uuid(),null,null,'create','{"departmentId":"SALES","type":"Topic","title":"Moderation fixture","body":"Public fixture text"}');
 hidden_thread:=(result->>'threadId')::uuid;
 result:=intracom.submit(w,eng,gen_random_uuid(),hidden_thread,1,'reply','{"body":"Unique hidden text fixture"}');
 hidden_reply:=(result->>'replyId')::uuid;
 perform intracom.submit(w,sales,gen_random_uuid(),hidden_thread,2,'hide-reply',jsonb_build_object('replyId',hidden_reply,'reason','Fixture moderation'));
 result:=intracom.list_threads(w,sales,allowed,'{"query":"Unique hidden text fixture"}');
 assert jsonb_array_length(result->'items')=0;
 detail:=intracom.read_thread(w,sales,allowed,hidden_thread);
 assert detail->'replies'->0->>'body' is null;
 assert (detail->'replies'->0->>'hidden')::boolean;
 assert position('Fixture moderation' in detail::text)=0;

 result:=intracom.toolbox_counts(w,sales,array['SALES','ENG','HR']);
 select sum(value::text::bigint) into total from jsonb_each(result->'counts');
 select count(*) into expected from intracom.thread where workspace_id=w and department_id<>'HR';
 assert total=expected;
 result:=intracom.toolbox_counts(w,sales,allowed,'ENG');
 assert (result->'counts'->>'Closed')::bigint=1;

 begin
   perform intracom.participation(w,sales,today,today,null,null,'Cebu');
   raise exception 'Unknown office source was silently accepted';
 exception when invalid_parameter_value then null; end;
 result:=intracom.participation(w,sales,today,today);
 select sum((p->>'total')::bigint) into total from jsonb_array_elements(result->'people') p;
 select (select count(*) from intracom.thread where workspace_id=w and department_id<>'HR')+
        (select count(*) from intracom.reply r join intracom.thread t on t.workspace_id=r.workspace_id and t.id=r.thread_id
           where r.workspace_id=w and t.department_id<>'HR' and r.hidden_at is null)
   into expected;
 assert total=expected;
 assert not exists(select 1 from jsonb_array_elements(result->'departments') p where p->>'department_id'='HR');
 result:=intracom.participation(w,sales,today,today,'SALES');
 assert (select sum((p->>'replies')::bigint)=2 from jsonb_array_elements(result->'people') p);
 -- Historical contribution must not be reassigned to the person's current company.
 update dda.person set company='WAO' where workspace_id=w and id=sales;
 result:=intracom.participation(w,sales,today,today,null,'WASS');
 assert jsonb_array_length(result->'people')=1 and result->'people'->0->>'author_id'=sales::text;
 raise notice 'INTRACOM_CORE_READ_PASS';
end $test$;
