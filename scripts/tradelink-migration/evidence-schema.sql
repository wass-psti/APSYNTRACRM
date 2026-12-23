-- Candidate schema for isolated acceptance only; not an automatic migration.
CREATE TABLE private.tradelink_historical_import_evidence (
 board_id uuid NOT NULL,
 workspace_id uuid NOT NULL,
 source_id text NOT NULL CHECK (length(source_id)>0),
 document_id uuid NOT NULL REFERENCES public.tradelink_documents(id),
 command jsonb NOT NULL CHECK (jsonb_typeof(command)='object'),
 imported_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(board_id,workspace_id,source_id),
 UNIQUE(document_id)
);
ALTER TABLE private.tradelink_historical_import_evidence ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.tradelink_historical_import_evidence FROM PUBLIC,anon,authenticated;
