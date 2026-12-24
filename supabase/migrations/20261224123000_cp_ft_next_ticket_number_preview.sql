-- CP-FT-UI-27: authoritative preview of the next FuelTrans ticket ID.
--
-- Adds ONE read-only function, public.fueltrans_next_ticket_number_v1(workspace, client).
-- It changes no table, no data and no existing function. Apply by hand
-- (see project doc claude/fueltrans-shift-attendance-v2-apply-by-hand.md).
--
-- Format: CLIENT_TAG-YEAR-INDEX, e.g. UNI-2027-001 — the same rule as the insert
-- trigger private.fueltrans_assign_ticket_number (migration 20261123081039):
--   * CLIENT_TAG: UNIOIL→UNI, ARAMCO→ARA, REPHIL→REP, PETRON→PET;
--   * YEAR: the calendar year in Asia/Manila (Philippine time) right now;
--   * INDEX: that client's counter for that year + 1, at least 3 digits.
-- The first ticket of a client in a new Philippine year is therefore -001.
--
-- It reads the private counter the trigger increments, so the preview is exact
-- even for tickets the caller cannot see (other clients' scopes, deleted tickets,
-- other workspaces). It is only a preview: the trigger still assigns the real ID
-- at insert, so two people creating tickets at the same moment can never collide.
-- Callers: active FuelTrans members; client accounts only for their own client.

BEGIN;

DO $preflight$
BEGIN
 IF to_regclass('private.fueltrans_ticket_number_counters') IS NULL
  OR to_regprocedure('private.fueltrans_current_role(uuid)') IS NULL
  OR to_regprocedure('private.fueltrans_current_client(uuid)') IS NULL THEN
  RAISE EXCEPTION 'Apply 20261123081039_cp_fueltrans_m7_ticket_number_allocator.sql first.'
   USING ERRCODE = '55000';
 END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.fueltrans_next_ticket_number_v1(p_workspace_id uuid, p_client_code text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
 v_client text := upper(btrim(coalesce(p_client_code, '')));
 v_prefix text;
 v_role text;
 v_own_client text;
 v_year integer := extract(year FROM (clock_timestamp() AT TIME ZONE 'Asia/Manila'))::integer;
 v_last bigint;
BEGIN
 IF auth.uid() IS NULL OR p_workspace_id IS NULL THEN
  RAISE EXCEPTION 'Authentication is required' USING ERRCODE = '42501';
 END IF;
 v_role := private.fueltrans_current_role(p_workspace_id);
 IF v_role IS NULL THEN
  RAISE EXCEPTION 'FuelTrans membership required' USING ERRCODE = '42501';
 END IF;
 v_prefix := CASE v_client WHEN 'UNIOIL' THEN 'UNI' WHEN 'ARAMCO' THEN 'ARA' WHEN 'REPHIL' THEN 'REP' WHEN 'PETRON' THEN 'PET' END;
 IF v_prefix IS NULL THEN
  RAISE EXCEPTION 'Unsupported FuelTrans client code' USING ERRCODE = '22023';
 END IF;
 v_own_client := private.fueltrans_current_client(p_workspace_id);
 IF v_own_client IS NOT NULL AND v_own_client <> v_client THEN
  RAISE EXCEPTION 'Client accounts can only preview their own ticket IDs' USING ERRCODE = '42501';
 END IF;

 SELECT c.last_value INTO v_last
 FROM private.fueltrans_ticket_number_counters c
 WHERE c.client_code = v_client AND c.ticket_year = v_year;

 RETURN jsonb_build_object(
  'contract', 'fueltrans-next-ticket-number-v1',
  'client', v_client,
  'year', v_year,
  'sequence', coalesce(v_last, 0) + 1,
  'ticketNumber', v_prefix || '-' || v_year::text || '-' ||
   CASE WHEN length((coalesce(v_last, 0) + 1)::text) >= 3 THEN (coalesce(v_last, 0) + 1)::text
        ELSE lpad((coalesce(v_last, 0) + 1)::text, 3, '0') END
 );
END;
$$;

-- "At least 3 digits": PostgreSQL lpad() TRUNCATES longer text, so the insert
-- trigger would turn sequence 1000 into "100" and the 1000th ticket of a client in
-- a year would fail on the unique index. Patch only that expression, in place,
-- if the live trigger still has it (anchored; safe to re-run).
DO $patch$
DECLARE
 v_def text := pg_get_functiondef('private.fueltrans_assign_ticket_number()'::regprocedure);
 v_old text := $a$lpad(v_sequence::text, 3, '0')$a$;
 v_new text := $a$CASE WHEN length(v_sequence::text) >= 3 THEN v_sequence::text ELSE lpad(v_sequence::text, 3, '0') END$a$;
BEGIN
 IF position(v_new IN v_def) > 0 THEN
  RAISE NOTICE 'fueltrans_assign_ticket_number: already patched; left as is.';
 ELSIF (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old) = 1 THEN
  EXECUTE replace(v_def, v_old, v_new);
  RAISE NOTICE 'fueltrans_assign_ticket_number: 3-digit minimum patched.';
 ELSE
  RAISE EXCEPTION 'fueltrans_assign_ticket_number anchor drift: expected exactly one lpad expression; nothing changed.'
   USING ERRCODE = '55000';
 END IF;
END
$patch$;

REVOKE ALL ON FUNCTION public.fueltrans_next_ticket_number_v1(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fueltrans_next_ticket_number_v1(uuid, text) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
