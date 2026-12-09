-- CP-INTRACOM-PORTAL-06A disposable PostgreSQL 17 acceptance.
-- Run after the existing core, directory and signed-RPC fixture scripts.
\set ON_ERROR_STOP on
\ir ../../supabase/migrations/20261209073500_cp_intracom_portal_06a_announcements_onboarding.sql

DO $$
BEGIN
  ASSERT NOT has_table_privilege('authenticated','intracom.announcement','select');
  ASSERT NOT has_table_privilege('authenticated','intracom.onboarding_assignment','select');
  ASSERT NOT has_function_privilege('anon','public.intracom_announcements_v1(uuid,text,integer,integer)','execute');
  ASSERT NOT has_function_privilege('anon','public.intracom_onboarding_v1(uuid)','execute');
  ASSERT has_function_privilege('authenticated','public.intracom_announcements_v1(uuid,text,integer,integer)','execute');
  ASSERT has_function_privilege('authenticated','intracom.signed_onboarding(uuid)','execute');
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid='intracom.announcement'::regclass);
  ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid='intracom.onboarding_assignment'::regclass);
END $$;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
SELECT set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000301',false);

DO $$
DECLARE
  w uuid:='00000000-0000-4000-8000-000000000001';
  sales uuid:='00000000-0000-4000-8000-000000000011';
  eng uuid:='00000000-0000-4000-8000-000000000012';
  result jsonb;
  listing jsonb;
  acknowledgement jsonb;
  v_announcement_id uuid;
  v_draft_id uuid;
  v_template_id uuid;
  v_step_one uuid;
  v_step_two uuid;
  v_assignment_id uuid;
  before_read timestamptz;
BEGIN
  result:=public.intracom_announcement_submit_v1(w,NULL,NULL,'create',jsonb_build_object(
    'title','Company safety briefing','body','Review the updated site briefing before the next shift.',
    'category','Operations','priority','Important','requiresAcknowledgement',true
  ));
  v_announcement_id:=(result->>'announcementId')::uuid;
  ASSERT result->>'contract'='intracom-announcement-command-v1';
  ASSERT (result->>'version')::integer=1 AND result->>'status'='published';

  listing:=public.intracom_announcements_v1(w,'published',50,0);
  ASSERT jsonb_array_length(listing->'items')=1;
  ASSERT listing->'items'->0->>'id'=v_announcement_id::text;
  ASSERT listing->'items'->0->>'authorId'=sales::text;
  ASSERT (listing->'items'->0->>'readCount')::integer=0;

  acknowledgement:=public.intracom_announcement_read_v1(w,v_announcement_id,false);
  before_read:=(acknowledgement->>'readAt')::timestamptz;
  ASSERT acknowledgement->>'contract'='intracom-announcement-read-v1';
  ASSERT acknowledgement->'acknowledgedAt'='null'::jsonb;
  acknowledgement:=public.intracom_announcement_read_v1(w,v_announcement_id,true);
  ASSERT (acknowledgement->>'readAt')::timestamptz=before_read;
  ASSERT (acknowledgement->>'acknowledgedAt')::timestamptz>=before_read;

  result:=public.intracom_announcement_submit_v1(w,v_announcement_id,1,'edit',
    '{"title":"Updated company safety briefing","body":"Review the revised site briefing."}');
  ASSERT (result->>'version')::integer=2;
  BEGIN
    PERFORM public.intracom_announcement_submit_v1(w,v_announcement_id,1,'edit','{"title":"Stale update"}');
    RAISE EXCEPTION 'Stale announcement edit accepted';
  EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
  END;

  result:=public.intracom_announcement_submit_v1(w,v_announcement_id,2,'pin','{}');
  ASSERT (result->>'version')::integer=3;
  result:=public.intracom_announcement_submit_v1(w,v_announcement_id,3,'archive','{}');
  ASSERT result->>'status'='archived';
  result:=public.intracom_announcement_submit_v1(w,v_announcement_id,4,'restore','{}');
  ASSERT result->>'status'='published';
  listing:=public.intracom_announcements_v1(w,'published',50,0);
  ASSERT (listing->'items'->0->>'pinned')::boolean;
  ASSERT (listing->'items'->0->>'readCount')::integer=1;
  ASSERT (listing->'items'->0->>'acknowledgementCount')::integer=1;
  ASSERT (listing->'items'->0->>'historyCount')::integer=5;

  result:=public.intracom_announcement_submit_v1(w,NULL,NULL,'create',
    '{"title":"Draft notice","body":"Draft only","status":"draft"}');
  v_draft_id:=(result->>'announcementId')::uuid;
  ASSERT result->>'status'='draft';
  ASSERT (public.intracom_announcements_v1(w,'draft',50,0)->>'total')::integer=1;
  result:=public.intracom_announcement_submit_v1(w,v_draft_id,1,'publish','{}');
  ASSERT result->>'status'='published';

  result:=public.intracom_onboarding_submit_v1(w,'template-create',
    '{"title":"New employee orientation","description":"A guided first-week checklist."}');
  v_template_id:=(result->'result'->>'templateId')::uuid;
  ASSERT result->>'contract'='intracom-onboarding-command-v1';

  result:=public.intracom_onboarding_submit_v1(w,'step-create',jsonb_build_object(
    'templateId',v_template_id,'title','Meet your team','description','Meet your team lead and colleagues.',
    'category','People','sortOrder',10,'required',true
  ));
  v_step_one:=(result->'result'->>'stepId')::uuid;
  result:=public.intracom_onboarding_submit_v1(w,'step-create',jsonb_build_object(
    'templateId',v_template_id,'title','Review optional resources','description','Browse the optional reference material.',
    'category','Resources','sortOrder',20,'required',false
  ));
  v_step_two:=(result->'result'->>'stepId')::uuid;

  result:=public.intracom_onboarding_submit_v1(w,'assign',jsonb_build_object(
    'templateId',v_template_id,'employeeId',eng,'dueDate','2026-12-20'
  ));
  v_assignment_id:=(result->'result'->>'assignmentId')::uuid;
  ASSERT result->'result'->>'status'='active';
  ASSERT (public.intracom_onboarding_submit_v1(w,'assign',jsonb_build_object(
    'templateId',v_template_id,'employeeId',eng,'dueDate','2026-12-20'
  ))->'result'->>'assignmentId')::uuid=v_assignment_id;

  listing:=public.intracom_onboarding_v1(w);
  ASSERT listing->>'contract'='intracom-onboarding-v1';
  ASSERT jsonb_array_length(listing->'templates')=1;
  ASSERT jsonb_array_length(listing->'steps')=2;
  ASSERT jsonb_array_length(listing->'assignments')=1;
  ASSERT listing->'assignments'->0->>'employeeId'=eng::text;
  ASSERT jsonb_array_length(listing->'assignments'->0->'progress')=2;

  result:=public.intracom_onboarding_submit_v1(w,'complete',jsonb_build_object(
    'assignmentId',v_assignment_id,'stepId',v_step_one,'notes','Completed during fixture acceptance.'
  ));
  ASSERT result->'result'->>'status'='completed';
  ASSERT (result->'result'->>'requiredSteps')::integer=1;
  ASSERT (result->'result'->>'completedRequiredSteps')::integer=1;

  result:=public.intracom_onboarding_submit_v1(w,'reopen-step',jsonb_build_object(
    'assignmentId',v_assignment_id,'stepId',v_step_one
  ));
  ASSERT result->'result'->>'status'='active';
  listing:=public.intracom_onboarding_v1(w);
  ASSERT (SELECT count(*)=1
    FROM jsonb_array_elements(listing->'assignments') AS assignments(value),
      jsonb_array_elements(assignments.value->'progress') AS progress(value)
    WHERE assignments.value->>'id'=v_assignment_id::text
      AND progress.value->>'stepId'=v_step_one::text
      AND progress.value->>'completedAt' IS NULL);

  result:=public.intracom_onboarding_submit_v1(w,'complete',jsonb_build_object(
    'assignmentId',v_assignment_id,'stepId',v_step_one
  ));
  ASSERT result->'result'->>'status'='completed';

  result:=public.intracom_onboarding_submit_v1(w,'step-update',jsonb_build_object(
    'stepId',v_step_two,'title','Optional reference library','required',false
  ));
  ASSERT result->'result'->>'stepId'=v_step_two::text;
  result:=public.intracom_onboarding_submit_v1(w,'step-archive',jsonb_build_object('stepId',v_step_two));
  listing:=public.intracom_onboarding_v1(w);
  ASSERT jsonb_array_length(listing->'steps')=1;

  result:=public.intracom_onboarding_submit_v1(w,'template-update',jsonb_build_object(
    'templateId',v_template_id,'description','Updated orientation checklist.'
  ));
  ASSERT (result->'result'->>'version')::integer=2;
  result:=public.intracom_onboarding_submit_v1(w,'template-archive',jsonb_build_object('templateId',v_template_id));
  ASSERT result->'result'->>'active'='false';

  RAISE NOTICE 'INTRACOM_06A_ANNOUNCEMENTS_ONBOARDING_PASS';
END $$;

SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
SELECT set_config('request.jwt.claim.session_id','00000000-0000-4000-8000-000000000302',false);

DO $$
DECLARE
  w uuid:='00000000-0000-4000-8000-000000000001';
  sales uuid:='00000000-0000-4000-8000-000000000011';
  v_announcement_id uuid;
  result jsonb;
BEGIN
  result:=public.intracom_announcements_v1(w,'published',50,0);
  ASSERT jsonb_array_length(result->'items')=2;
  v_announcement_id:=(result->'items'->0->>'id')::uuid;
  result:=public.intracom_announcement_read_v1(w,v_announcement_id,false);
  ASSERT result->>'workspaceId'=w::text;
  ASSERT (public.intracom_onboarding_v1(w)->>'contract')='intracom-onboarding-v1';
  RAISE NOTICE 'INTRACOM_06A_CROSS_SESSION_READ_PASS';
END $$;

RESET ROLE;
\echo INTRACOM_PORTAL_06A_POSTGRES_PASS
