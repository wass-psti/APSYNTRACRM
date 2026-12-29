-- CP-CRM-DB-CPU-RECOVERY-01A M1: suppress stale and unchanged sidebar writes.
-- A retry carrying the exact persisted tree is idempotent even when its revision is old.
-- A different tree with a stale revision still receives SQLSTATE 40001.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';

DO $patch$
DECLARE
  d text;
  sig constant regprocedure := 'public.apsyntra_content_tree_set(uuid,jsonb,bigint)'::regprocedure;
BEGIN
  d := pg_catalog.replace(pg_catalog.pg_get_functiondef(sig), E'\r\n', E'\n');

  IF pg_catalog.strpos(d, 'CP-CRM-DB-CPU-RECOVERY-01A M1') > 0 THEN
    RAISE NOTICE 'Sidebar idempotency guard already installed; left as is';
    RETURN;
  END IF;

  IF pg_catalog.md5(d) <> '6b1655ad4711434c33ddc5ec79f96db1' THEN
    RAISE EXCEPTION 'Sidebar content-tree function drifted; inspect the live definition before patching.'
      USING ERRCODE = '55000';
  END IF;

  IF pg_catalog.cardinality(pg_catalog.string_to_array(d, ' current_revision bigint;')) <> 2
     OR pg_catalog.cardinality(pg_catalog.string_to_array(d,
       ' SELECT revision INTO current_revision
 FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id FOR UPDATE;')) <> 2
     OR pg_catalog.cardinality(pg_catalog.string_to_array(d,
       ' IF coalesce(current_revision, 0) IS DISTINCT FROM coalesce(p_revision, -1) THEN
  RAISE EXCEPTION ''The sidebar was changed by someone else. Refresh and try again.'' USING ERRCODE = ''40001'';
 END IF;')) <> 2 THEN
    RAISE EXCEPTION 'Sidebar idempotency patch anchors drifted; no changes applied.'
      USING ERRCODE = '55000';
  END IF;

  d := pg_catalog.replace(d, ' current_revision bigint;',
    E' current_revision bigint;\n current_tree jsonb;');

  d := pg_catalog.replace(d,
    ' SELECT revision INTO current_revision
 FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id FOR UPDATE;',
    ' SELECT revision, tree INTO current_revision, current_tree
 FROM private.apsyntra_workspace_content_tree WHERE workspace_id = p_workspace_id FOR UPDATE;');

  d := pg_catalog.replace(d,
    E' IF coalesce(current_revision, 0) IS DISTINCT FROM coalesce(p_revision, -1) THEN\n'
    ||E'  RAISE EXCEPTION ''The sidebar was changed by someone else. Refresh and try again.'' USING ERRCODE = ''40001'';\n'
    ||E' END IF;',
    E' -- CP-CRM-DB-CPU-RECOVERY-01A M1: exact replay is a no-op, even from a stale client.\n'
    ||E' -- Different content still uses the authoritative revision compare-and-swap.\n'
    ||E' IF current_tree IS NOT DISTINCT FROM p_tree THEN\n'
    ||E'  RETURN public.apsyntra_content_tree_read(p_workspace_id);\n'
    ||E' END IF;\n'
    ||E' IF coalesce(current_revision, 0) IS DISTINCT FROM coalesce(p_revision, -1) THEN\n'
    ||E'  RAISE EXCEPTION ''The sidebar was changed by someone else. Refresh and try again.'' USING ERRCODE = ''40001'';\n'
    ||E' END IF;');

  IF pg_catalog.strpos(d, 'current_tree IS NOT DISTINCT FROM p_tree') = 0
     OR pg_catalog.strpos(d, 'CP-CRM-DB-CPU-RECOVERY-01A M1') = 0
     OR pg_catalog.strpos(d, 'coalesce(current_revision, 0) IS DISTINCT FROM coalesce(p_revision, -1)') = 0
     OR pg_catalog.length(d) <= 0 THEN
    RAISE EXCEPTION 'Sidebar idempotency rewrite incomplete; no changes applied.'
      USING ERRCODE = '55000';
  END IF;

  EXECUTE d;
END;
$patch$;

COMMIT;
