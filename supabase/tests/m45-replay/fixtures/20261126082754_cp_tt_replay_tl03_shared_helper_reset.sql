-- CP-TT-CRM-02A.8 disposable-only TradeLink shared-access helper reset.
-- The immediately preceding verification migration has now validated the
-- exact helper definition and created the projection function. Remove only
-- this temporary prerequisite so registered migration 20261126093000 can
-- execute its original absent-helper preflight and create/grant the helper.
BEGIN;

DO $tl03_helper_reset_preflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL
  OR md5(pg_get_functiondef('private.tl03_can_view_documents(uuid)'::regprocedure))
    IS DISTINCT FROM '2004d7244c468f4d25047ab8f9f0d566'
 THEN
  RAISE EXCEPTION 'TradeLink temporary helper changed before reset';
 END IF;
END;
$tl03_helper_reset_preflight$;

DROP FUNCTION private.tl03_can_view_documents(uuid);

DO $tl03_helper_reset_postflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'TradeLink temporary helper was not removed';
 END IF;
END;
$tl03_helper_reset_postflight$;

COMMIT;
