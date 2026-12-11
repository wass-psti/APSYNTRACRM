\set ON_ERROR_STOP on
BEGIN;
SELECT set_config('request.jwt.claim.sub',:'actor',true);
SELECT set_config('request.jwt.claim.session_id',:'sid',true);
SELECT set_config('cp01c.doc',:'doc',true);
SELECT set_config('cp01c.stage',:'stage',true);
SELECT set_config('cp01c.action',:'action',true);
SELECT set_config('cp01c.request',:'request',true);
SELECT set_config('cp01c.expected',:'expected',true);
SET LOCAL ROLE authenticated;
DO $command$
DECLARE board uuid:='264ca40d-6e4a-4e4f-97e6-3bd77c97cd88';
 doc uuid:=current_setting('cp01c.doc')::uuid; stage_name text:=current_setting('cp01c.stage');
 action_name text:=current_setting('cp01c.action'); expected text:=current_setting('cp01c.expected'); receipt jsonb;
BEGIN
 BEGIN
  IF action_name='approve' THEN
   receipt:=public.tl03_validate_review_again(board,doc,1,stage_name,current_setting('cp01c.request')::uuid);
  ELSE
   receipt:=public.tl03_quotation_decide(board,doc,1,action_name,'Synthetic independent-session decision');
  END IF;
  IF expected='conflict' THEN RAISE EXCEPTION 'Expected a competing command conflict'; END IF;
  IF (receipt->>'idempotent')::boolean IS DISTINCT FROM (expected='replay') THEN RAISE EXCEPTION 'Unexpected command idempotency'; END IF;
  RAISE NOTICE 'PASS concurrent % % %',action_name,stage_name,receipt->>'state';
 EXCEPTION WHEN SQLSTATE 'PT409' THEN
  IF expected<>'conflict' THEN RAISE; END IF;
  RAISE NOTICE 'PASS competing % correctly conflicts',action_name;
 END;
END $command$;
SELECT pg_sleep(:hold);
COMMIT;
