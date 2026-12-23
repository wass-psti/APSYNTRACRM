-- CP-INTRACOM-NATIVE-01A.1 replay-compatible counterpart.
-- The exact approved 35-user UUID roster is preserved in the applied-only
-- production archive. Historical and disposable replays must not seed it.
DO $compat$
BEGIN
  RAISE NOTICE 'INTRACOM ordinary posting roster is production-specific; no grants are seeded by this replay-compatible migration.';
END;
$compat$;
