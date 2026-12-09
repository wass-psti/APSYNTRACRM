-- CP-DB-MIGRATION-SOURCE-01: compatibility marker for an applied-only duplicate.
-- Production already records this version. The original SQL remains preserved in
-- supabase/applied-only/20261203031632_cp_tt_ot_bootstrap_self_review_recovery.sql.
-- Its byte-identical canonical source is 20261203091000_cp_tt_ot_bootstrap_self_review_recovery.sql.
-- This no-op migration satisfies Supabase's exact-version inventory without
-- re-executing the archived SQL.
SELECT 1;
