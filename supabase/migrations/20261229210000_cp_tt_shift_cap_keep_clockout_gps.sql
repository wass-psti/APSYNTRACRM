-- CP-TT-SHIFT-CAP-KEEP-GPS-01
-- An employee who presses Clock Out after their cap (9 paid hours, lunch
-- excluded, or the end of approved OT) has the recorded clock-out moved back
-- to the cap by private.tt_clock_out_policy_cap (CP-TT-SHIFT-CAP-01). That
-- function also replaced the employee's captured GPS with a server
-- "not_captured" marker. The Board projection
-- (private.tt_board_projection_upsert) requires captured clock-out GPS, so
-- the whole clock-out failed with "Clock-out GPS fix incomplete" and the
-- session stayed open (Dec 29, 2026: six refused attempts from one employee).
--
-- Keep the GPS the employee's device captured for this clock-out; only the
-- time moves to the cap. The server marker remains only for a closed record
-- that carries no captured fix. The confirmation row the cap already writes is
-- unchanged, so the press still counts as the GPS clock-out that the next
-- clock-in requires.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

DO $cap$
DECLARE
  source text;
  patched text;
BEGIN
  IF to_regprocedure('private.tt_clock_out_policy_cap(uuid,uuid,jsonb,timestamptz,jsonb,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Shift cap function is missing';
  END IF;
  source:=pg_catalog.pg_get_functiondef(
    'private.tt_clock_out_policy_cap(uuid,uuid,jsonb,timestamptz,jsonb,jsonb)'::regprocedure);

  IF pg_catalog.strpos(source,'CP-TT-SHIFT-CAP-KEEP-GPS-01')>0 THEN
    RAISE NOTICE 'CP-TT-SHIFT-CAP-KEEP-GPS-01 is already installed; no change required';
    RETURN;
  END IF;

  -- Exactly one server marker in the cap's clock-out object (any line endings).
  IF pg_catalog.cardinality(pg_catalog.regexp_split_to_array(source,
       '''geo'',pg_catalog\.jsonb_build_object\(''status'',''not_captured'',''source'',''server-auto-clockout'',\s+''generatedAt'',pg_catalog\.to_char\(p_pressed AT TIME ZONE ''UTC'',v_fmt\)\)'))<>2 THEN
    RAISE EXCEPTION 'Shift cap clock-out GPS expression did not match exactly once; no changes applied';
  END IF;

  patched:=pg_catalog.regexp_replace(source,
    '''geo'',pg_catalog\.jsonb_build_object\(''status'',''not_captured'',''source'',''server-auto-clockout'',\s+''generatedAt'',pg_catalog\.to_char\(p_pressed AT TIME ZONE ''UTC'',v_fmt\)\)',
    '''geo'',CASE WHEN pg_catalog.jsonb_typeof(p_closed#>''{clockOut,geo}'')=''object'' -- CP-TT-SHIFT-CAP-KEEP-GPS-01
        AND p_closed#>>''{clockOut,geo,status}''=''captured''
        AND p_closed#>>''{clockOut,geo,latitude}'' IS NOT NULL
        AND p_closed#>>''{clockOut,geo,longitude}'' IS NOT NULL
        AND p_closed#>>''{clockOut,geo,accuracy}'' IS NOT NULL
      THEN p_closed#>''{clockOut,geo}''
      ELSE pg_catalog.jsonb_build_object(''status'',''not_captured'',''source'',''server-auto-clockout'',
      ''generatedAt'',pg_catalog.to_char(p_pressed AT TIME ZONE ''UTC'',v_fmt)) END');

  IF pg_catalog.strpos(patched,'CP-TT-SHIFT-CAP-KEEP-GPS-01')=0
     OR pg_catalog.strpos(patched,'THEN p_closed#>''{clockOut,geo}''')=0
     OR pg_catalog.strpos(patched,'''timestamp'',pg_catalog.to_char(v_cutoff AT TIME ZONE ''UTC'',v_fmt)')=0
     OR pg_catalog.strpos(patched,'INSERT INTO private.tt_clockout_confirmations')=0 THEN
    RAISE EXCEPTION 'Shift cap rewrite validation failed; no changes applied';
  END IF;

  EXECUTE patched;
END;
$cap$;

COMMIT;
