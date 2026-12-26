-- Required rules do not require restoration of unrelated hidden groups.
CREATE FUNCTION private.wm_status_policy_seed_restored_group_v1(p_board uuid,p_group uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s private.wm_status_policy_v1%ROWTYPE; c public.work_board_columns%ROWTYPE; def text; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board,'manage') IS DISTINCT FROM true
 OR private.wm_status_policy_ordinary_v1(p_board) IS DISTINCT FROM true
 OR NOT EXISTS(SELECT 1 FROM public.work_board_groups g WHERE g.id=p_group AND g.board_id=p_board) OR private.wm_r143c_hidden_v1(p_group) THEN
  RAISE EXCEPTION 'Restored group scope invalid' USING ERRCODE='42501';
 END IF;
 FOR s IN SELECT * FROM private.wm_status_policy_v1 WHERE board_id=p_board AND required LOOP
  SELECT * INTO c FROM public.work_board_columns WHERE id=s.column_id AND board_id=p_board;
  def:=c.config->>'default_label_id';
  IF c.id IS NULL OR def IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(c.config->'labels') l WHERE l->>'id'=def AND l->>'active'='true')
   OR (s.allowed_label_ids IS NOT NULL AND NOT (def=ANY(s.allowed_label_ids))) THEN RAISE EXCEPTION 'Required Status default is invalid' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id
    WHERE i.group_id=p_group AND i.board_id=p_board AND r.column_id=c.id) THEN
   RAISE EXCEPTION 'Restore cannot seed Status with imported extended references' USING ERRCODE='PT409';
  END IF;
  INSERT INTO private.wm_status_seed_v1(tx_id,column_id) VALUES(txid_current(),c.id);
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT i.id,c.id,to_jsonb(def),actor,clock_timestamp() FROM public.work_board_items i
   LEFT JOIN public.work_board_item_values v ON v.item_id=i.id AND v.column_id=c.id
   WHERE i.board_id=p_board AND i.group_id=p_group AND i.archived_at IS NULL
   AND (v.value IS NULL OR v.value IN ('null'::jsonb,'""'::jsonb))
   ON CONFLICT(item_id,column_id) DO UPDATE SET value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at
   WHERE work_board_item_values.value IS NULL OR work_board_item_values.value IN ('null'::jsonb,'""'::jsonb);
  DELETE FROM private.wm_status_seed_v1 WHERE tx_id=txid_current() AND column_id=c.id;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION private.wm_status_policy_seed_restored_group_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.wm_board_status_settings_v1(p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_expected_revision bigint DEFAULT NULL::bigint, p_config jsonb DEFAULT NULL::jsonb, p_fill_blanks boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 -- Archived/trashed groups remain unchanged; required defaults are seeded when restored.
 IF req AND p_fill_blanks AND EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r WHERE r.column_id=c.id) THEN
  RAISE EXCEPTION 'Imported extended references need separate qualification before filling defaults' USING ERRCODE='PT409'; END IF;
 IF req AND NOT p_fill_blanks AND EXISTS(SELECT 1 FROM public.work_board_items i
  LEFT JOIN public.work_board_item_values v ON v.item_id=i.id AND v.column_id=c.id
  WHERE i.board_id=b.id AND i.archived_at IS NULL AND NOT private.wm_r143c_hidden_v1(i.group_id) AND (v.value IS NULL OR v.value IN ('null'::jsonb,'""'::jsonb))) THEN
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
END $function$;
CREATE OR REPLACE FUNCTION public.wm_r143_group_lifecycle_v2(p_workspace_id uuid, p_board_id uuid, p_group_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_expected_item_count bigint DEFAULT NULL::bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE actor uuid:=auth.uid(); b public.work_boards%ROWTYPE; g public.work_board_groups%ROWTYPE; saved private.wm_r143_group_recovery_v2%ROWTYPE; n bigint; revised timestamptz;
BEGIN
 IF actor IS NULL OR p_workspace_id IS NULL OR p_board_id IS NULL OR p_group_id IS NULL OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Signed ordinary board management required' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('archive','trash','restore') OR p_expected_updated_at IS NULL OR (p_action='restore' AND p_expected_item_count IS NOT NULL) OR (p_action<>'restore' AND (p_expected_item_count IS NULL OR p_expected_item_count<0)) THEN RAISE EXCEPTION 'Invalid lifecycle request' USING ERRCODE='22023'; END IF;
 -- Serialize with Status policy activation and ordinary cell writes.
 PERFORM private.wm_status_policy_lock_v1(p_board_id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_board_id::text,0));
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 PERFORM 1 FROM public.work_board_members WHERE board_id=p_board_id ORDER BY user_id FOR UPDATE;
 IF b.id IS NULL OR b.workspace_id IS DISTINCT FROM p_workspace_id OR p_workspace_id IS DISTINCT FROM public.current_workspace_id(actor) OR private.wm_r142_ordinary_board_v1(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=actor AND p.status='active') OR NOT EXISTS(SELECT 1 FROM public.workspace_members m WHERE m.workspace_id=p_workspace_id AND m.user_id=actor AND m.active) THEN RAISE EXCEPTION 'Board scope or permission changed' USING ERRCODE='42501'; END IF;
 SELECT * INTO g FROM public.work_board_groups WHERE id=p_group_id AND board_id=p_board_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Group changed; refresh' USING ERRCODE='40001'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE group_id=p_group_id ORDER BY id FOR UPDATE;
 SELECT count(*) INTO n FROM public.work_board_items WHERE group_id=p_group_id;
 SELECT * INTO saved FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id FOR UPDATE;
 revised:=clock_timestamp();
 IF p_action='restore' THEN
  IF saved.group_id IS NULL OR saved.board_id IS DISTINCT FROM p_board_id OR saved.occurred_at IS DISTINCT FROM p_expected_updated_at OR saved.item_count<>n THEN RAISE EXCEPTION 'Recovery record changed; refresh' USING ERRCODE='40001'; END IF;
  DELETE FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group_id;
  IF EXISTS(SELECT 1 FROM private.wm_status_policy_v1 WHERE board_id=p_board_id AND required) THEN
   PERFORM private.wm_status_policy_seed_restored_group_v1(p_board_id,p_group_id);
  END IF;
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
 ELSE
  IF saved.group_id IS NOT NULL OR g.updated_at IS DISTINCT FROM p_expected_updated_at OR n<>p_expected_item_count THEN RAISE EXCEPTION 'Group or item count changed; refresh' USING ERRCODE='40001'; END IF;
  IF (SELECT count(*) FROM public.work_board_groups x WHERE x.board_id=p_board_id AND NOT private.wm_r143c_hidden_v1(x.id))<=1 THEN RAISE EXCEPTION 'Keep at least one active group' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_items WHERE group_id=p_group_id AND board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_files f JOIN public.work_board_items i ON i.id=f.item_id WHERE i.group_id=p_group_id AND (f.board_id<>p_board_id OR f.storage_path NOT LIKE p_board_id::text||'/'||i.id::text||'/%')) THEN RAISE EXCEPTION 'Group or file scope mismatch' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.work_board_item_values v JOIN public.work_board_items i ON i.id=v.item_id JOIN public.work_board_columns c ON c.id=v.column_id WHERE i.group_id=p_group_id AND c.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_item_updates u JOIN public.work_board_items i ON i.id=u.item_id WHERE i.group_id=p_group_id AND u.board_id<>p_board_id) OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs r JOIN public.work_board_items i ON i.id=r.item_id JOIN public.work_board_columns c ON c.id=r.column_id WHERE i.group_id=p_group_id AND (r.board_id<>p_board_id OR c.board_id<>p_board_id)) THEN RAISE EXCEPTION 'Group collaboration scope mismatch' USING ERRCODE='55000'; END IF;
  PERFORM private.wm_r143c_check_links_v1(p_group_id);
  UPDATE public.work_board_groups SET updated_at=revised WHERE id=p_group_id;
  INSERT INTO private.wm_r143_group_recovery_v2 VALUES(p_group_id,p_board_id,p_action,revised,actor,n);
 END IF;
 PERFORM public.work_board_log(p_board_id,CASE p_action WHEN 'restore' THEN 'group.restored' WHEN 'trash' THEN 'group.trashed' ELSE 'group.archived' END,'Group lifecycle updated','group',p_group_id::text,jsonb_build_object('title',g.title,'action',p_action,'item_count',n));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board_id;
 RETURN jsonb_build_object('boardId',p_board_id,'groupId',p_group_id,'action',p_action,'updatedAt',revised,'itemCount',n);
END $function$;
NOTIFY pgrst,'reload schema';
