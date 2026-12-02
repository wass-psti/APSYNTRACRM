-- CP-TT-CRM-02A.8 disposable-only TradeLink helper reset.
-- Runs after the historical projection verification and immediately before
-- registered migration 20261126093000 creates the helper with its real grants.
BEGIN;
DO $reset_preflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NULL
  OR md5(pg_get_functiondef('private.tl03_can_view_documents(uuid)'::regprocedure))
    IS DISTINCT FROM '2004d7244c468f4d25047ab8f9f0d566'
 THEN RAISE EXCEPTION 'Temporary TradeLink helper missing or drifted before reset'; END IF;
END;
$reset_preflight$;
DROP FUNCTION private.tl03_can_view_documents(uuid);
DO $reset_postflight$
BEGIN
 IF to_regprocedure('private.tl03_can_view_documents(uuid)') IS NOT NULL
 THEN RAISE EXCEPTION 'Temporary TradeLink helper was not removed'; END IF;
END;
$reset_postflight$;
COMMIT;
