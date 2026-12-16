-- CP-FRT-APPROVAL-WORKFLOW-02A.1: compatible transfer evidence storage.
-- Existing records remain byte-for-byte unchanged. RPC integration follows
-- in this same feature branch before qualification and promotion.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';

ALTER TABLE public.frt_bank_executions
 ADD COLUMN confirmation_details text,
 ALTER COLUMN bank_name DROP NOT NULL,
 ALTER COLUMN transaction_reference DROP NOT NULL;

ALTER TABLE public.frt_bank_executions
 ADD CONSTRAINT frt_bank_execution_evidence_format CHECK (
  (confirmation_details IS NULL AND bank_name IS NOT NULL
    AND transaction_reference IS NOT NULL)
  OR
  (confirmation_details IS NOT NULL AND length(btrim(confirmation_details)) > 0
    AND bank_name IS NULL AND transaction_reference IS NULL)
 );

COMMIT;
