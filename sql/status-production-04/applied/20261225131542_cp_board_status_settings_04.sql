-- CP-BOARD-STATUS-SETTINGS-04: production-qualified ordinary Status settings.
-- Ordinary custom Status policies: notifications, required, validation,
-- and edit ACL. Column view ACL activation is intentionally not exposed.
-- Existing public table grants and application functions are not changed.
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='30s';
DO $$ BEGIN
 IF to_regprocedure('private.wm_board_config_session_active()') IS NULL
 OR to_regprocedure('private.wm_board_is_protected(uuid)') IS NULL
 OR to_regprocedure('public.work_board_access(uuid,text)') IS NULL
 OR to_regprocedure('public.work_board_log(uuid,text,text,text,text,jsonb)') IS NULL
 OR to_regprocedure('public.current_workspace_id(uuid)') IS NULL
 THEN RAISE EXCEPTION 'Status policy baseline prerequisites missing'; END IF;
END $$;

CREATE TABLE private.wm_status_policy_v1(
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 revision bigint NOT NULL CHECK(revision>0),
 required boolean NOT NULL DEFAULT false,
 allowed_label_ids text[],
 edit_allowed_user_ids uuid[],
 notification_recipient_ids uuid[] NOT NULL DEFAULT '{}',
 notification_label_ids text[],
 updated_by uuid NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX wm_status_policy_board_v1_idx ON private.wm_status_policy_v1(board_id);
CREATE TABLE private.wm_status_seed_v1(
 tx_id bigint NOT NULL,column_id uuid NOT NULL,
 PRIMARY KEY(tx_id,column_id)
);
CREATE TABLE private.wm_status_notification_v1(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE CASCADE,
 column_id uuid NOT NULL REFERENCES public.work_board_columns(id) ON DELETE CASCADE,
 item_id uuid NOT NULL REFERENCES public.work_board_items(id) ON DELETE CASCADE,
 recipient_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 label_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 read_at timestamptz
);
CREATE INDEX wm_status_notification_inbox_v1_idx ON private.wm_status_notification_v1
 (recipient_id,workspace_id,created_at DESC,id DESC);
CREATE INDEX wm_status_notification_unread_v1_idx ON private.wm_status_notification_v1
 (recipient_id,workspace_id,board_id) WHERE read_at IS NULL;
CREATE INDEX wm_status_notification_board_v1_idx ON private.wm_status_notification_v1(board_id);
CREATE INDEX wm_status_notification_column_v1_idx ON private.wm_status_notification_v1(column_id);
CREATE INDEX wm_status_notification_item_v1_idx ON private.wm_status_notification_v1(item_id);
ALTER TABLE private.wm_status_policy_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_status_seed_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.wm_status_notification_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.wm_status_policy_v1,private.wm_status_seed_v1,private.wm_status_notification_v1 FROM PUBLIC,anon,authenticated;

CREATE FUNCTION private.wm_status_policy_ordinary_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=p_board AND b.status='active'
 AND b.archived_at IS NULL AND b.trashed_at IS NULL
 AND private.wm_board_is_protected(b.id) IS FALSE
 AND coalesce(b.description,'') NOT ILIKE '[APSYNTRA:MODULE:%'
 AND lower(b.name) NOT IN ('apsyntra qa','fueltrans standalone','tool traceability','toolbox issues','fund released tracker','fueltrack+ v3','tradelink','timetracker attendance','timetracker','order intake','employee evaluation','charter navigator','aps aims','material request hub','material sourcing','employee directory','biometrics time log','inventory material requests','system validated time logs')
 AND b.id NOT IN ('b520cefe-6abb-446a-abec-ae5589329a99','47df2cdc-503a-4a22-a35c-06f72be5c56b','e761b849-f144-4ad2-a418-af9e68b5cc58','f36da8fe-8d9d-4629-9938-12533cb3ca39','7af78b3f-67bf-4600-9aa1-9006d19d486e','264ca40d-6e4a-4e4f-97e6-3bd77c97cd88','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','d045708b-6e36-4f0a-92fc-f0b8baf93de3','d1593528-36a6-4644-82f9-58873d3c136b','8219a2a9-be85-479e-af0c-e4a399495f58','991d8263-fc7d-49f0-9207-387edd51d299','617c4c0f-e343-4b3b-8456-50d47dcbaf99'))
$$;
CREATE FUNCTION private.wm_status_policy_lock_v1(p_board uuid,p_exclusive boolean DEFAULT true) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 -- Dedicated, per-board lock: shared for ordinary writes, exclusive for settings/schema.
 IF NOT (CASE WHEN p_exclusive THEN pg_try_advisory_xact_lock(hashtextextended('apsyntra.status.policy:'||p_board::text,0))
 ELSE pg_try_advisory_xact_lock_shared(hashtextextended('apsyntra.status.policy:'||p_board::text,0)) END) THEN
  RAISE EXCEPTION 'Board is busy; refresh before retrying' USING ERRCODE='PT409';
 END IF;
END $$;
CREATE FUNCTION private.wm_status_policy_active_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_status_policy_v1 s WHERE s.board_id=p_board AND
 (s.required OR s.allowed_label_ids IS NOT NULL OR s.edit_allowed_user_ids IS NOT NULL OR cardinality(s.notification_recipient_ids)>0))
$$;
CREATE FUNCTION private.wm_status_policy_json_v1(p_board uuid,p_column uuid,p_at timestamptz) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('board_id',p_board,'column_id',p_column,'updated_at',p_at,
 'revision',coalesce(s.revision,0),'required',coalesce(s.required,false),
 'allowed_label_ids',s.allowed_label_ids,'edit_allowed_user_ids',s.edit_allowed_user_ids,
 'notification_recipient_ids',coalesce(s.notification_recipient_ids,'{}'::uuid[]),
 'notification_label_ids',s.notification_label_ids,'view_restriction_supported',false)
 FROM (SELECT 1) a LEFT JOIN private.wm_status_policy_v1 s ON s.column_id=p_column AND s.board_id=p_board
$$;

-- Strict cell enforcement runs after the actual operation, not on an attempted
-- INSERT that becomes an UPDATE through ON CONFLICT. Any denial rolls back the
-- caller transaction, including import/bulk writes and audit.
CREATE FUNCTION private.wm_status_policy_cell_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.work_board_columns%ROWTYPE; i public.work_board_items%ROWTYPE;
 s private.wm_status_policy_v1%ROWTYPE; cid uuid; iid uuid; old_value jsonb; new_value jsonb;
 seed boolean; label_id text; actor uuid:=auth.uid(); ws uuid; moved_board uuid;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.column_id IS DISTINCT FROM OLD.column_id OR NEW.item_id IS DISTINCT FROM OLD.item_id) THEN
  FOR moved_board IN SELECT DISTINCT board_id FROM public.work_board_columns
   WHERE id IN (OLD.column_id,NEW.column_id) AND data_type='status' ORDER BY board_id LOOP
   IF private.wm_status_policy_ordinary_v1(moved_board) OR private.wm_status_policy_active_v1(moved_board) THEN
    PERFORM private.wm_status_policy_lock_v1(moved_board,false);
   END IF;
  END LOOP;
  IF EXISTS(SELECT 1 FROM private.wm_status_policy_v1 x WHERE x.column_id IN (OLD.column_id,NEW.column_id)
   AND (x.required OR x.allowed_label_ids IS NOT NULL OR x.edit_allowed_user_ids IS NOT NULL OR cardinality(x.notification_recipient_ids)>0)) THEN
   RAISE EXCEPTION 'Move is unavailable for a governed Status column; remove settings first' USING ERRCODE='42501';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN cid:=OLD.column_id;iid:=OLD.item_id;old_value:=OLD.value;
 ELSE cid:=NEW.column_id;iid:=NEW.item_id;new_value:=NEW.value;
  IF TG_OP='UPDATE' THEN old_value:=OLD.value; END IF;
 END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=cid;
 SELECT * INTO i FROM public.work_board_items WHERE id=iid;
 -- Normal FK cascades on a deleted item or column are allowed; an active
 -- governed column itself cannot be deleted by the schema guard below.
 IF c.id IS NULL OR i.id IS NULL THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF c.data_type<>'status' OR c.system_key IS NOT NULL OR
    NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_') THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 -- Take the policy lock for every eligible write, even before any policy has
 -- been created, so enabling a rule cannot race an ungoverned cell write.
 IF private.wm_status_policy_ordinary_v1(c.board_id) OR EXISTS(SELECT 1 FROM private.wm_status_policy_v1 x WHERE x.column_id=c.id) THEN
  PERFORM private.wm_status_policy_lock_v1(c.board_id,false);
 END IF;
 SELECT * INTO s FROM private.wm_status_policy_v1 WHERE column_id=c.id AND board_id=c.board_id;
 IF s.column_id IS NULL OR NOT (s.required OR s.allowed_label_ids IS NOT NULL OR s.edit_allowed_user_ids IS NOT NULL OR cardinality(s.notification_recipient_ids)>0)
 THEN IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF; END IF;
 IF c.board_id<>i.board_id THEN RAISE EXCEPTION 'Status item/column board mismatch' USING ERRCODE='23503'; END IF;
 IF TG_OP='UPDATE' AND old_value IS NOT DISTINCT FROM new_value THEN RETURN NEW; END IF;
 label_id:=CASE WHEN jsonb_typeof(new_value)='string' THEN new_value#>>'{}' ELSE NULL END;
 seed:=TG_OP<>'DELETE' AND coalesce(old_value,'null'::jsonb) IN ('null'::jsonb,'""'::jsonb)
  AND label_id=c.config->>'default_label_id'
  AND EXISTS(SELECT 1 FROM private.wm_status_seed_v1 x WHERE x.tx_id=txid_current() AND x.column_id=c.id);
 IF s.edit_allowed_user_ids IS NOT NULL AND NOT coalesce(seed,false)
 AND (actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true OR (public.work_board_access(c.board_id,'manage') IS DISTINCT FROM true
   AND (NOT (actor=ANY(s.edit_allowed_user_ids)) OR public.work_board_access(c.board_id,'edit') IS DISTINCT FROM true))) THEN
  RAISE EXCEPTION 'Status column editing is restricted' USING ERRCODE='42501';
 END IF;
 IF s.required AND i.archived_at IS NULL AND (label_id IS NULL OR label_id='') THEN
  RAISE EXCEPTION 'This Status column is required' USING ERRCODE='22023';
 END IF;
 IF new_value IS NOT NULL AND new_value NOT IN ('null'::jsonb,'""'::jsonb) THEN
  IF label_id IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=label_id)
   OR (s.allowed_label_ids IS NOT NULL AND NOT (label_id=ANY(s.allowed_label_ids))) THEN
   RAISE EXCEPTION 'Status is not permitted by the column validation rule' USING ERRCODE='22023';
  END IF;
 END IF;
 IF TG_OP<>'DELETE' AND actor IS NOT NULL AND NOT coalesce(seed,false) AND label_id IS NOT NULL
 AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND old_value IS DISTINCT FROM new_value
 AND cardinality(s.notification_recipient_ids)>0
 AND (s.notification_label_ids IS NULL OR label_id=ANY(s.notification_label_ids)) THEN
  SELECT workspace_id INTO ws FROM public.work_boards WHERE id=c.board_id;
  INSERT INTO private.wm_status_notification_v1(workspace_id,board_id,column_id,item_id,recipient_id,actor_id,label_id)
   SELECT ws,c.board_id,c.id,i.id,m.user_id,actor,label_id
   FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
   WHERE m.board_id=c.board_id AND m.role IN ('owner','editor','viewer')
    AND m.user_id=ANY(s.notification_recipient_ids) AND m.user_id<>actor;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
CREATE TRIGGER wm_status_policy_cell_v1 AFTER INSERT OR UPDATE OR DELETE ON public.work_board_item_values
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_policy_cell_v1();

-- Serialize item creation/restoration/moves with rule activation. Cross-board
-- moves with active rules are not silently remapped into or out of an ACL.
CREATE FUNCTION private.wm_status_policy_item_lock_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.board_id IS NOT DISTINCT FROM NEW.board_id
  AND OLD.archived_at IS NOT DISTINCT FROM NEW.archived_at THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' AND OLD.board_id<>NEW.board_id THEN
  IF private.wm_status_policy_ordinary_v1(OLD.board_id) OR private.wm_status_policy_active_v1(OLD.board_id) THEN
   PERFORM private.wm_status_policy_lock_v1(OLD.board_id,false);
  END IF;
 END IF;
 IF private.wm_status_policy_ordinary_v1(NEW.board_id) OR private.wm_status_policy_active_v1(NEW.board_id) THEN
  PERFORM private.wm_status_policy_lock_v1(NEW.board_id,false);
 END IF;
 IF TG_OP='UPDATE' AND OLD.board_id<>NEW.board_id AND
 (private.wm_status_policy_active_v1(OLD.board_id) OR private.wm_status_policy_active_v1(NEW.board_id)) THEN
  RAISE EXCEPTION 'Cross-board moves with active Status settings require separate qualification' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_status_policy_item_lock_v1 BEFORE INSERT OR UPDATE ON public.work_board_items
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_policy_item_lock_v1();

-- Default seeding is private, explicit, and scoped to this transaction+column.
-- Existing nonblank cells are never overwritten. A nested cell trigger can
-- authorize only this default transition, not arbitrary writes.
CREATE FUNCTION private.wm_status_policy_seed_defaults_v1(p_board uuid,p_column uuid,p_item uuid DEFAULT NULL) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c public.work_board_columns%ROWTYPE;s private.wm_status_policy_v1%ROWTYPE; n integer; actor uuid:=auth.uid(); def text;
BEGIN
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column AND board_id=p_board;
 SELECT * INTO s FROM private.wm_status_policy_v1 WHERE column_id=p_column AND board_id=p_board;
 def:=c.config->>'default_label_id';
 IF actor IS NULL OR c.id IS NULL OR s.required IS DISTINCT FROM true OR def IS NULL
 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=def AND l->>'active'='true')
 OR (s.allowed_label_ids IS NOT NULL AND NOT (def=ANY(s.allowed_label_ids))) THEN
  RAISE EXCEPTION 'Required Status has no permitted default label' USING ERRCODE='22023';
 END IF;
 INSERT INTO private.wm_status_seed_v1(tx_id,column_id) VALUES(txid_current(),p_column);
 INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
 SELECT i.id,p_column,to_jsonb(def),actor,clock_timestamp() FROM public.work_board_items i
 LEFT JOIN public.work_board_item_values v ON v.item_id=i.id AND v.column_id=p_column
 WHERE i.board_id=p_board AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND (p_item IS NULL OR i.id=p_item)
 AND (v.value IS NULL OR v.value IN ('null'::jsonb,'""'::jsonb))
 ON CONFLICT(item_id,column_id) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at
 WHERE work_board_item_values.value IS NULL OR work_board_item_values.value IN ('null'::jsonb,'""'::jsonb);
 GET DIAGNOSTICS n=ROW_COUNT;
 DELETE FROM private.wm_status_seed_v1 WHERE tx_id=txid_current() AND column_id=p_column;
 RETURN n;
END $$;
CREATE FUNCTION private.wm_status_policy_item_defaults_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE i public.work_board_items%ROWTYPE;s private.wm_status_policy_v1%ROWTYPE;
BEGIN
 IF TG_OP='UPDATE' AND OLD.board_id IS NOT DISTINCT FROM NEW.board_id
 AND OLD.archived_at IS NOT DISTINCT FROM NEW.archived_at THEN RETURN NEW; END IF;
 SELECT * INTO i FROM public.work_board_items WHERE id=NEW.id;
 IF i.id IS NULL OR i.archived_at IS NOT NULL OR private.wm_r143c_hidden_v1(i.group_id) THEN RETURN NEW; END IF;
 FOR s IN SELECT * FROM private.wm_status_policy_v1 WHERE board_id=i.board_id AND required LOOP
  IF NOT EXISTS(SELECT 1 FROM public.work_board_item_values v WHERE v.item_id=i.id AND v.column_id=s.column_id
   AND v.value IS NOT NULL AND v.value NOT IN ('null'::jsonb,'""'::jsonb)) THEN
   PERFORM private.wm_status_policy_seed_defaults_v1(i.board_id,s.column_id,i.id);
  END IF;
 END LOOP;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER wm_status_policy_item_defaults_v1 AFTER INSERT OR UPDATE ON public.work_board_items
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.wm_status_policy_item_defaults_v1();

-- Treat governing metadata as protected. No drop/conversion/remapping with an
-- active rule; managers can explicitly remove rules first. Normal board/item
-- deletion cascades are unaffected. Label renames/colors remain available.
CREATE FUNCTION private.wm_status_policy_schema_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_status_policy_v1%ROWTYPE;
BEGIN
 IF OLD.data_type<>'status' OR OLD.system_key IS NOT NULL THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM public.work_boards b WHERE b.id=OLD.board_id) THEN RETURN OLD; END IF;
 IF TG_OP='UPDATE' AND NEW.id=OLD.id AND NEW.board_id=OLD.board_id AND NEW.data_type=OLD.data_type
 AND NEW.column_key=OLD.column_key AND NEW.system_key IS NOT DISTINCT FROM OLD.system_key
 AND NEW.required IS NOT DISTINCT FROM OLD.required AND NEW.config IS NOT DISTINCT FROM OLD.config THEN RETURN NEW; END IF;
 IF private.wm_status_policy_ordinary_v1(OLD.board_id) OR EXISTS(SELECT 1 FROM private.wm_status_policy_v1 x WHERE x.column_id=OLD.id) THEN
  PERFORM private.wm_status_policy_lock_v1(OLD.board_id);
 END IF;
 SELECT * INTO s FROM private.wm_status_policy_v1 WHERE column_id=OLD.id;
 IF s.column_id IS NULL OR NOT (s.required OR s.allowed_label_ids IS NOT NULL OR s.edit_allowed_user_ids IS NOT NULL OR cardinality(s.notification_recipient_ids)>0) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Remove active Status settings before deleting this column' USING ERRCODE='42501'; END IF;
 IF NEW.data_type<>OLD.data_type OR NEW.board_id<>OLD.board_id OR NEW.id<>OLD.id OR NEW.system_key IS DISTINCT FROM OLD.system_key
  OR NEW.column_key<>OLD.column_key OR NEW.required IS DISTINCT FROM OLD.required THEN
  RAISE EXCEPTION 'Remove active Status settings before converting this column' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(coalesce(s.allowed_label_ids,'{}')||coalesce(s.notification_label_ids,'{}')) a(id)
  WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.config->'labels') l WHERE l->>'id'=a.id AND l->>'active'='true'))
 OR (s.required AND (NOT EXISTS(SELECT 1 FROM jsonb_array_elements(NEW.config->'labels') l WHERE l->>'id'=NEW.config->>'default_label_id' AND l->>'active'='true')
  OR (s.allowed_label_ids IS NOT NULL AND NOT (NEW.config->>'default_label_id'=ANY(s.allowed_label_ids))))) THEN
  RAISE EXCEPTION 'Remove or update Status settings before changing referenced labels/default' USING ERRCODE='22023';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER wm_status_policy_schema_guard_v1 BEFORE UPDATE OR DELETE ON public.work_board_columns
 FOR EACH ROW EXECUTE FUNCTION private.wm_status_policy_schema_guard_v1();

-- The one signed manager RPC. Whole settings record + exact board and policy
-- revision; no client-owned authorization or partial updates.
CREATE FUNCTION public.wm_board_status_settings_v1(
 p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_action text,
 p_expected_revision bigint DEFAULT NULL,p_config jsonb DEFAULT NULL,p_fill_blanks boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE;c public.work_board_columns%ROWTYPE;s private.wm_status_policy_v1%ROWTYPE;
 req boolean; allowed text[]; editors uuid[]; recipients uuid[]; notify_labels text[]; def text; k text; filled integer:=0;
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true OR NOT private.wm_status_policy_ordinary_v1(p_board_id) THEN
  RAISE EXCEPTION 'Ordinary board management denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save') THEN RAISE EXCEPTION 'Invalid settings operation' USING ERRCODE='22023'; END IF;
 IF p_action='save' THEN PERFORM private.wm_status_policy_lock_v1(p_board_id);
  SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 ELSE SELECT * INTO b FROM public.work_boards WHERE id=p_board_id; END IF;
 IF b.id IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board revision changed; refresh' USING ERRCODE='PT409'; END IF;
 IF public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true OR NOT private.wm_status_policy_ordinary_v1(p_board_id) THEN
  RAISE EXCEPTION 'Ordinary board management denied' USING ERRCODE='42501'; END IF;
 IF p_action='save' THEN
  SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE NOWAIT;
 ELSE SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id; END IF;
 IF c.id IS NULL OR c.data_type<>'status' OR c.system_key IS NOT NULL OR c.required OR
 NOT (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_') THEN
  RAISE EXCEPTION 'Only ordinary custom Status columns are supported' USING ERRCODE='42501'; END IF;
 IF p_action='read' THEN RETURN private.wm_status_policy_json_v1(b.id,c.id,b.updated_at); END IF;
 SELECT * INTO s FROM private.wm_status_policy_v1 WHERE column_id=c.id;
 IF p_expected_revision IS DISTINCT FROM coalesce(s.revision,0) THEN RAISE EXCEPTION 'Status settings revision changed; refresh' USING ERRCODE='PT409'; END IF;
 IF jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR jsonb_typeof(p_config->'required') IS DISTINCT FROM 'boolean'
 OR NOT (p_config ?& ARRAY['required','allowed_label_ids','edit_allowed_user_ids','notification_recipient_ids','notification_label_ids'])
 OR EXISTS(SELECT 1 FROM jsonb_object_keys(p_config) a(key) WHERE key NOT IN ('required','allowed_label_ids','edit_allowed_user_ids','notification_recipient_ids','notification_label_ids')) THEN
  RAISE EXCEPTION 'Invalid Status settings; view ACL is not activated' USING ERRCODE='22023'; END IF;
 FOREACH k IN ARRAY ARRAY['allowed_label_ids','edit_allowed_user_ids','notification_recipient_ids','notification_label_ids'] LOOP
  IF jsonb_typeof(p_config->k) NOT IN ('null','array') OR (k='notification_recipient_ids' AND jsonb_typeof(p_config->k)<>'array') THEN
   RAISE EXCEPTION 'Invalid Status settings list' USING ERRCODE='22023'; END IF;
  IF jsonb_typeof(p_config->k)='array' THEN
   IF jsonb_array_length(p_config->k)>100 OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_config->k) x WHERE jsonb_typeof(x)<>'string')
    OR (SELECT count(*) FROM jsonb_array_elements_text(p_config->k))<>(SELECT count(DISTINCT x) FROM jsonb_array_elements_text(p_config->k) x) THEN
    RAISE EXCEPTION 'Status settings lists must contain unique valid selections' USING ERRCODE='22023'; END IF;
  END IF;
 END LOOP;
 p_fill_blanks:=coalesce(p_fill_blanks,false);
 req:=(p_config->>'required')::boolean;
 IF jsonb_typeof(p_config->'allowed_label_ids')='array' THEN allowed:=ARRAY(SELECT x FROM jsonb_array_elements_text(p_config->'allowed_label_ids') x); END IF;
 IF jsonb_typeof(p_config->'notification_label_ids')='array' THEN notify_labels:=ARRAY(SELECT x FROM jsonb_array_elements_text(p_config->'notification_label_ids') x); END IF;
 IF jsonb_typeof(p_config->'edit_allowed_user_ids')='array' THEN editors:=ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(p_config->'edit_allowed_user_ids') x); END IF;
 recipients:=ARRAY(SELECT x::uuid FROM jsonb_array_elements_text(p_config->'notification_recipient_ids') x);
 IF allowed IS NOT NULL AND cardinality(allowed)=0 OR notify_labels IS NOT NULL AND cardinality(notify_labels)=0 THEN
  RAISE EXCEPTION 'Select one or more labels or disable the rule' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(coalesce(allowed,'{}')||coalesce(notify_labels,'{}')) a(id)
 WHERE NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=a.id AND l->>'active'='true')) THEN
  RAISE EXCEPTION 'Only current active Status labels may be selected' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM unnest(coalesce(editors,'{}')) a(id) WHERE NOT EXISTS(
 SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 WHERE m.board_id=b.id AND m.user_id=a.id AND m.role IN ('owner','editor')))
 OR EXISTS(SELECT 1 FROM unnest(recipients) a(id) WHERE NOT EXISTS(
 SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 WHERE m.board_id=b.id AND m.user_id=a.id AND m.role IN ('owner','editor','viewer'))) THEN
  RAISE EXCEPTION 'Selections must be active board members with the appropriate role' USING ERRCODE='42501'; END IF;
 def:=c.config->>'default_label_id';
 IF req AND (def IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=def AND l->>'active'='true')
 OR (allowed IS NOT NULL AND NOT (def=ANY(allowed)))) THEN
  RAISE EXCEPTION 'Required Status default must be active and allowed' USING ERRCODE='22023'; END IF;
 IF allowed IS NOT NULL AND EXISTS(SELECT 1 FROM public.work_board_item_values v
  WHERE v.column_id=c.id AND v.value IS NOT NULL AND v.value NOT IN ('null'::jsonb,'""'::jsonb)
   AND (jsonb_typeof(v.value)<>'string' OR NOT (v.value#>>'{}'=ANY(allowed)))) THEN
  RAISE EXCEPTION 'Existing Status values conflict with validation; correct them first' USING ERRCODE='22023'; END IF;
 IF req AND private.wm_r143c_board_has_recovery_v1(b.id) THEN
  RAISE EXCEPTION 'Restore recovered groups before enabling or changing required Status settings' USING ERRCODE='PT409'; END IF;
 IF req AND p_fill_blanks AND EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r WHERE r.column_id=c.id) THEN
  RAISE EXCEPTION 'Imported extended references need separate qualification before filling defaults' USING ERRCODE='PT409'; END IF;
 IF req AND NOT p_fill_blanks AND EXISTS(SELECT 1 FROM public.work_board_items i
  LEFT JOIN public.work_board_item_values v ON v.item_id=i.id AND v.column_id=c.id
  WHERE i.board_id=b.id AND i.archived_at IS NULL AND (v.value IS NULL OR v.value IN ('null'::jsonb,'""'::jsonb))) THEN
  RAISE EXCEPTION 'Blank Status cells exist; fill them explicitly before requiring this column' USING ERRCODE='22023'; END IF;
 INSERT INTO private.wm_status_policy_v1(column_id,board_id,revision,required,allowed_label_ids,edit_allowed_user_ids,notification_recipient_ids,notification_label_ids,updated_by)
 VALUES(c.id,b.id,coalesce(s.revision,0)+1,req,allowed,editors,recipients,notify_labels,auth.uid())
 ON CONFLICT(column_id) DO UPDATE SET revision=excluded.revision,required=excluded.required,
  allowed_label_ids=excluded.allowed_label_ids,edit_allowed_user_ids=excluded.edit_allowed_user_ids,
  notification_recipient_ids=excluded.notification_recipient_ids,notification_label_ids=excluded.notification_label_ids,
  updated_by=excluded.updated_by,updated_at=clock_timestamp();
 IF req AND p_fill_blanks THEN filled:=private.wm_status_policy_seed_defaults_v1(b.id,c.id); END IF;
 PERFORM public.work_board_log(b.id,'column.status_settings_updated','Status column settings updated','column',c.id::text,
  jsonb_build_object('required',req,'validation_enabled',allowed IS NOT NULL,'edit_restricted',editors IS NOT NULL,
  'notification_enabled',cardinality(recipients)>0,'defaulted_rows',filled));
 UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=clock_timestamp() WHERE id=b.id RETURNING updated_at INTO b.updated_at;
 RETURN private.wm_status_policy_json_v1(b.id,c.id,b.updated_at)||jsonb_build_object('filled_rows',filled);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_status_settings_v1(uuid,uuid,timestamptz,text,bigint,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_settings_v1(uuid,uuid,timestamptz,text,bigint,jsonb,boolean) TO authenticated;

CREATE FUNCTION public.wm_board_status_settings_read_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT public.wm_board_status_settings_v1(p_board_id,p_column_id,p_expected_updated_at,'read')
$$;
REVOKE ALL ON FUNCTION public.wm_board_status_settings_read_v1(uuid,uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_settings_read_v1(uuid,uuid,timestamptz) TO authenticated;

-- In-app notices: current recipient, workspace, active profile/session and
-- current board-view permission are checked again when reading/acknowledging.
CREATE FUNCTION public.wm_board_status_notifications_v1(p_workspace_id uuid,p_limit integer DEFAULT 50)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid notification page size' USING ERRCODE='22023'; END IF;
 WITH visible AS MATERIALIZED (
  SELECT n.id,n.board_id,n.item_id,n.created_at,n.read_at,b.name AS board_name,c.name AS column_name,
   coalesce((SELECT l->>'name' FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=n.label_id LIMIT 1),'Status changed') AS label_name
  FROM private.wm_status_notification_v1 n JOIN public.work_boards b ON b.id=n.board_id
  JOIN public.work_board_columns c ON c.id=n.column_id AND c.board_id=b.id
  JOIN public.work_board_items i ON i.id=n.item_id AND i.board_id=b.id
  WHERE n.recipient_id=actor AND n.workspace_id=p_workspace_id AND b.workspace_id=p_workspace_id
  AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND public.work_board_access(b.id,'view') IS TRUE
 ), page AS (SELECT * FROM visible ORDER BY created_at DESC,id DESC LIMIT p_limit)
 SELECT jsonb_build_object('workspace_id',p_workspace_id,'unread_count',(SELECT count(*) FROM visible WHERE read_at IS NULL),
 'rows',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
CREATE FUNCTION public.wm_board_status_notification_read_v1(p_workspace_id uuid,p_notification_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid();v private.wm_status_notification_v1%ROWTYPE;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.current_workspace_id(actor) IS DISTINCT FROM p_workspace_id THEN
  RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 UPDATE private.wm_status_notification_v1 n SET read_at=coalesce(n.read_at,clock_timestamp())
 WHERE n.id=p_notification_id AND n.recipient_id=actor AND n.workspace_id=p_workspace_id
 AND EXISTS(SELECT 1 FROM public.work_boards b JOIN public.work_board_items i ON i.board_id=b.id
  WHERE b.id=n.board_id AND b.workspace_id=p_workspace_id AND b.status='active' AND b.archived_at IS NULL AND b.trashed_at IS NULL
  AND i.id=n.item_id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND public.work_board_access(b.id,'view') IS TRUE)
 RETURNING n.* INTO v;
 IF v.id IS NULL THEN RAISE EXCEPTION 'Notification access denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('id',v.id,'workspace_id',v.workspace_id,'read_at',v.read_at);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_status_notifications_v1(uuid,integer),public.wm_board_status_notification_read_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_status_notifications_v1(uuid,integer),public.wm_board_status_notification_read_v1(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION private.wm_status_policy_ordinary_v1(uuid),private.wm_status_policy_lock_v1(uuid,boolean),
 private.wm_status_policy_active_v1(uuid),private.wm_status_policy_json_v1(uuid,uuid,timestamptz),
 private.wm_status_policy_cell_v1(),private.wm_status_policy_item_lock_v1(),private.wm_status_policy_seed_defaults_v1(uuid,uuid,uuid),
 private.wm_status_policy_item_defaults_v1(),private.wm_status_policy_schema_guard_v1() FROM PUBLIC,anon,authenticated;
NOTIFY pgrst,'reload schema';
