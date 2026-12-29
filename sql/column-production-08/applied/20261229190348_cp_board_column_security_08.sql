DO $drift$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_status_assert_copy_safe_v1' AND md5(pg_get_functiondef(p.oid))='5a574682c85bdd85eb87a045826e299a') THEN RAISE EXCEPTION 'Definition drift: private.wm_status_assert_copy_safe_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_status_view_board_guard_v1' AND md5(pg_get_functiondef(p.oid))='2dc9197bcf3b6e3b6c3a64755a7dd528') THEN RAISE EXCEPTION 'Definition drift: private.wm_status_view_board_guard_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_status_view_policy_set_v1' AND md5(pg_get_functiondef(p.oid))='6c2d15593b554dd33704bbbe457b5456') THEN RAISE EXCEPTION 'Definition drift: private.wm_status_view_policy_set_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='private' AND p.proname='wm_status_view_schema_guard_v1' AND md5(pg_get_functiondef(p.oid))='f938e70b018c4efed5dc94de6460bdda') THEN RAISE EXCEPTION 'Definition drift: private.wm_status_view_schema_guard_v1'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_set_board_cell' AND md5(pg_get_functiondef(p.oid))='a1201b2a3fb90df88b6a680e44d529dc') THEN RAISE EXCEPTION 'Definition drift: public.wm_set_board_cell'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='wm_set_board_cell_if_current' AND md5(pg_get_functiondef(p.oid))='edfc5c436ea6ff4d826438a0bc170726') THEN RAISE EXCEPTION 'Definition drift: public.wm_set_board_cell_if_current'; END IF;
END $drift$;
-- CP-BOARD-COLUMN-SECURITY-08. Generalize ordinary independent custom column access.
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='90s';
CREATE TABLE private.wm_column_edit_acl_v1(
 column_id uuid PRIMARY KEY REFERENCES public.work_board_columns(id) ON DELETE RESTRICT,
 board_id uuid NOT NULL REFERENCES public.work_boards(id) ON DELETE RESTRICT,
 allowed_user_ids uuid[] NOT NULL CHECK (cardinality(allowed_user_ids)<=500 AND array_position(allowed_user_ids,NULL) IS NULL),
 changed_by uuid NOT NULL, changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX wm_column_edit_acl_v1_board_idx ON private.wm_column_edit_acl_v1(board_id);
ALTER TABLE private.wm_column_edit_acl_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.wm_column_edit_acl_v1 FROM PUBLIC,anon,authenticated;


CREATE FUNCTION private.wm_column_access_target_v1(p_board uuid,p_column uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_board_columns c WHERE c.board_id=p_board AND c.id=p_column AND c.data_type IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline') AND c.system_key IS NULL AND NOT c.required
 AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 AND coalesce(c.config->'item_id_v1','false'::jsonb)<>'true'::jsonb);
$$;
CREATE FUNCTION private.wm_column_edit_active_v1(p_board uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_column_edit_acl_v1 WHERE board_id=p_board)
$$;
CREATE FUNCTION private.wm_column_can_edit_v1(p_column uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM private.wm_column_edit_acl_v1 WHERE column_id=p_column)
 OR EXISTS(SELECT 1 FROM private.wm_column_edit_acl_v1 a WHERE a.column_id=p_column
 AND auth.uid() IS NOT NULL AND private.wm_board_config_session_active() IS TRUE
 AND public.work_board_access(a.board_id,'edit') IS TRUE
 AND (public.work_board_access(a.board_id,'manage') IS TRUE OR auth.uid()=ANY(a.allowed_user_ids)))
$$;
CREATE FUNCTION private.wm_column_assert_edit_v1(p_column uuid) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.wm_column_can_edit_v1(p_column) THEN RAISE EXCEPTION 'Column editing is restricted' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION private.wm_column_governed_v1(p_column uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_column_edit_acl_v1 WHERE column_id=p_column)
 OR EXISTS(SELECT 1 FROM private.wm_status_view_acl_v1 WHERE column_id=p_column)
$$;
REVOKE ALL ON FUNCTION private.wm_column_access_target_v1(uuid,uuid),private.wm_column_edit_active_v1(uuid),private.wm_column_can_edit_v1(uuid),private.wm_column_assert_edit_v1(uuid),private.wm_column_governed_v1(uuid) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION private.wm_status_view_policy_set_v1(p_board uuid, p_column uuid, p_expected timestamp with time zone, p_allowed uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; actor uuid:=auth.uid();
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM true
 OR public.work_board_access(p_board,'manage') IS DISTINCT FROM true
 OR private.wm_status_policy_ordinary_v1(p_board) IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Ordinary board manage access required' USING ERRCODE='42501'; END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board,true);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board FOR UPDATE;
 IF b.updated_at IS DISTINCT FROM p_expected OR p_expected IS NULL THEN
  RAISE EXCEPTION 'Board changed; refresh before updating column view access' USING ERRCODE='PT409'; END IF;
 IF public.work_board_access(p_board,'manage') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Board access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column AND board_id=p_board FOR UPDATE;
 IF c.id IS NULL OR NOT private.wm_column_access_target_v1(p_board,p_column) THEN
  RAISE EXCEPTION 'Eligible independent custom column required' USING ERRCODE='42501'; END IF;
 IF p_allowed IS NULL THEN
  DELETE FROM private.wm_status_view_acl_v1 WHERE column_id=p_column;
 ELSE
  IF NOT private.wm_status_view_eligible_v1(p_board) THEN
   RAISE EXCEPTION 'View restrictions are available only on independent ordinary boards' USING ERRCODE='42501'; END IF;
  IF cardinality(p_allowed)>500 OR array_position(p_allowed,NULL) IS NOT NULL
   OR EXISTS(SELECT 1 FROM unnest(p_allowed) x WHERE NOT EXISTS(
    SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id
    JOIN public.workspace_members wm ON wm.user_id=m.user_id AND wm.workspace_id=b.workspace_id AND wm.active
    WHERE m.board_id=p_board AND m.user_id=x AND p.status='active')) THEN
   RAISE EXCEPTION 'Only active board members may be selected' USING ERRCODE='42501'; END IF;
  INSERT INTO private.wm_status_view_acl_v1(column_id,board_id,allowed_user_ids,changed_by)
  VALUES(p_column,p_board,ARRAY(SELECT DISTINCT x FROM unnest(p_allowed) x ORDER BY x),actor)
  ON CONFLICT(column_id) DO UPDATE SET allowed_user_ids=excluded.allowed_user_ids,changed_by=actor,changed_at=clock_timestamp();
 END IF;
 PERFORM public.work_board_log(p_board,'column.updated',CASE WHEN p_allowed IS NULL THEN 'Column view restriction removed' ELSE 'Column view access updated' END,
 'column',p_column::text,jsonb_build_object('view_restricted',p_allowed IS NOT NULL));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=p_board RETURNING * INTO b;
 RETURN jsonb_build_object('board_id',p_board,'column_id',p_column,'updated_at',b.updated_at,'restricted',p_allowed IS NOT NULL,'allowed_user_ids',CASE WHEN p_allowed IS NULL THEN NULL ELSE ARRAY(SELECT DISTINCT x FROM unnest(p_allowed) x ORDER BY x) END,'view_restriction_supported',true);
END $function$;

CREATE OR REPLACE FUNCTION private.wm_status_assert_copy_safe_v1(p_board uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 -- Prevent declassification into copies that cannot carry ACL metadata.
 PERFORM private.wm_status_policy_lock_v1(p_board,false);
 IF private.wm_status_view_active_v1(p_board) OR private.wm_column_edit_active_v1(p_board) THEN
  RAISE EXCEPTION 'Remove column access restrictions before copying or replacing this board' USING ERRCODE='42501';
 END IF;
END $function$;

CREATE OR REPLACE FUNCTION private.wm_status_view_board_guard_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 IF (private.wm_status_view_active_v1(OLD.id) OR private.wm_column_edit_active_v1(OLD.id)) AND
 (NEW.workspace_id IS DISTINCT FROM OLD.workspace_id OR NEW.name IS DISTINCT FROM OLD.name
 OR NEW.description IS DISTINCT FROM OLD.description) THEN
  RAISE EXCEPTION 'Remove view restrictions before changing board identity or workspace' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION private.wm_status_view_schema_guard_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b uuid;
BEGIN
 b:=CASE WHEN TG_OP='DELETE' THEN OLD.board_id ELSE NEW.board_id END;
 IF private.wm_status_policy_ordinary_v1(b) OR private.wm_status_view_active_v1(b) THEN
  PERFORM private.wm_status_policy_lock_v1(b,true);
 END IF;
 IF TG_OP='INSERT' THEN
  IF private.wm_status_view_active_v1(b) AND NEW.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files') THEN
   RAISE EXCEPTION 'Remove view restrictions before creating dependent column types' USING ERRCODE='42501'; END IF;
  RETURN NEW;
 END IF;
 IF TG_OP='DELETE' THEN
  IF private.wm_column_governed_v1(OLD.id) THEN
   RAISE EXCEPTION 'Remove the column access restriction first' USING ERRCODE='42501'; END IF;
  RETURN OLD;
 END IF;
 IF NEW.board_id IS DISTINCT FROM OLD.board_id AND
    (private.wm_status_view_active_v1(OLD.board_id) OR private.wm_status_view_active_v1(b)) THEN
  RAISE EXCEPTION 'Restricted board column move denied' USING ERRCODE='42501';
 END IF;
 IF private.wm_status_view_active_v1(b) AND NEW.data_type NOT IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline','phone','rating','percentage','files') THEN
  RAISE EXCEPTION 'Remove view restrictions before creating dependent column types' USING ERRCODE='42501'; END IF;
 IF private.wm_column_governed_v1(OLD.id)
 AND (NEW.board_id IS DISTINCT FROM OLD.board_id OR NEW.data_type IS DISTINCT FROM OLD.data_type
 OR NEW.system_key IS DISTINCT FROM OLD.system_key OR NEW.column_key IS DISTINCT FROM OLD.column_key
 OR NEW.required IS DISTINCT FROM OLD.required OR coalesce(NEW.config->'item_id_v1','false'::jsonb)='true'::jsonb
 OR public.work_board_access(OLD.board_id,'manage') IS DISTINCT FROM TRUE OR NOT private.wm_status_can_view_v1(OLD.id)) THEN
  RAISE EXCEPTION 'Restricted column schema change denied' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $function$;


CREATE FUNCTION private.wm_column_access_cell_guard_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cid uuid; iid uuid; b uuid;
BEGIN
 IF TG_OP='UPDATE' AND (OLD.column_id IS DISTINCT FROM NEW.column_id OR OLD.item_id IS DISTINCT FROM NEW.item_id)
 AND (private.wm_column_governed_v1(OLD.column_id) OR private.wm_column_governed_v1(NEW.column_id)) THEN
  RAISE EXCEPTION 'Restricted cell remapping denied' USING ERRCODE='42501'; END IF;
 cid:=CASE WHEN TG_OP='DELETE' THEN OLD.column_id ELSE NEW.column_id END;
 iid:=CASE WHEN TG_OP='DELETE' THEN OLD.item_id ELSE NEW.item_id END;
 SELECT board_id INTO b FROM public.work_board_columns WHERE id=cid;
 -- Item/column FK cascades remain allowed; independent column deletion is already guarded.
 IF b IS NULL OR (TG_OP='DELETE' AND NOT EXISTS(SELECT 1 FROM public.work_board_items WHERE id=iid)) THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
 IF private.wm_status_policy_ordinary_v1(b) OR private.wm_column_governed_v1(cid) THEN
  PERFORM private.wm_status_policy_lock_v1(b,false);
 END IF;
 IF TG_TABLE_NAME='work_board_import_extended_refs' THEN PERFORM private.wm_status_assert_visible_v1(cid); END IF;
 PERFORM private.wm_column_assert_edit_v1(cid);
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END $$;
REVOKE ALL ON FUNCTION private.wm_column_access_cell_guard_v1() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER wm_column_access_cells_v1 BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_item_values
 FOR EACH ROW EXECUTE FUNCTION private.wm_column_access_cell_guard_v1();
CREATE TRIGGER wm_column_access_refs_v1 BEFORE INSERT OR UPDATE OR DELETE ON public.work_board_import_extended_refs
 FOR EACH ROW EXECUTE FUNCTION private.wm_column_access_cell_guard_v1();

CREATE OR REPLACE FUNCTION public.wm_set_board_cell_if_current(p_item_id uuid, p_column_id uuid, p_value jsonb, p_expected_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  i public.work_board_items%rowtype;
  c public.work_board_columns%rowtype;
  current_value jsonb;
  next_title text;
  audit_payload jsonb;
begin
  -- Lock the item to serialize compare-and-set decisions for both system and
  -- custom cells belonging to this item.
  select * into i from public.work_board_items where id=p_item_id for update;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then
    raise exception 'Board edit access denied' using errcode='42501';
  end if;

  -- A NULL column id represents the intrinsic item title. Modern Boards may
  -- intentionally have an empty/custom-only schema, so title concurrency cannot
  -- depend on the presence of a legacy system title column.
  if p_column_id is not null then
    if private.wm_status_policy_ordinary_v1(i.board_id) then perform private.wm_status_policy_lock_v1(i.board_id,false); end if;
    perform private.wm_status_assert_visible_v1(p_column_id);
    perform private.wm_column_assert_edit_v1(p_column_id);
  end if;
  if p_column_id is null then
    current_value:=to_jsonb(i.title);
  else
    select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
    if c.id is null then raise exception 'Column does not belong to this board'; end if;

    if c.system_key='title' then current_value:=to_jsonb(i.title);
    elsif c.system_key='status' then current_value:=coalesce(to_jsonb(i.status),'null'::jsonb);
    elsif c.system_key='assignee' then current_value:=coalesce(to_jsonb(i.assignee_id::text),'null'::jsonb);
    elsif c.system_key='due_date' then current_value:=coalesce(to_jsonb(i.due_date::text),'null'::jsonb);
    elsif c.system_key='notes' then current_value:=to_jsonb(coalesce(i.notes,''));
    else
      select value into current_value from public.work_board_item_values where item_id=i.id and column_id=c.id;
      current_value:=coalesce(current_value,'null'::jsonb);
    end if;
  end if;

  if current_value is distinct from coalesce(p_expected_value,'null'::jsonb) then
    raise exception 'This Board value changed in another session. Reload the latest value before saving.' using errcode='PT409';
  end if;

  if p_column_id is null then
    if p_value is null or jsonb_typeof(p_value)<>'string' then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    next_title:=btrim(p_value#>>'{}');
    if char_length(next_title) not between 1 and 240 then
      raise exception 'Item name must contain 1-240 characters';
    end if;
    update public.work_board_items set title=next_title,updated_by=auth.uid(),updated_at=now() where id=i.id returning title into next_title;
    update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
    audit_payload:=jsonb_build_object('column_id',null,'column_name','Item','column_key','title');
    if private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at) then
      audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,current_value,to_jsonb(next_title));
    end if;
    perform public.work_board_log(i.board_id,'item.cell_updated','Item name updated','item',i.id::text,audit_payload);
  else
    perform public.wm_set_board_cell(p_item_id,p_column_id,p_value);
  end if;
end $function$;

CREATE OR REPLACE FUNCTION public.wm_set_board_cell(p_item_id uuid, p_column_id uuid, p_value jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i public.work_board_items%rowtype; c public.work_board_columns%rowtype; v jsonb; t text; u uuid; d date;
  capture_history boolean:=false; before_value jsonb; after_value jsonb; audit_payload jsonb;
begin
  select * into i from public.work_board_items where id=p_item_id;
  if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
  -- Serialize ordinary Board writes against the same item lock as CAS. Do not
  -- change the write path or audit payload of a native/protected application.
  capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  if capture_history then
    select * into i from public.work_board_items where id=p_item_id for update;
    if i.id is null or not public.work_board_access(i.board_id,'edit') then raise exception 'Board edit access denied' using errcode='42501'; end if;
    capture_history:=private.wm_board_edit_history_scope_v1(i.board_id,i.group_id,i.archived_at);
  end if;
  select * into c from public.work_board_columns where id=p_column_id and board_id=i.board_id;
  if c.id is null then raise exception 'Column does not belong to this board'; end if;
  if private.wm_status_policy_ordinary_v1(i.board_id) then perform private.wm_status_policy_lock_v1(i.board_id,false); end if;
  perform private.wm_status_assert_visible_v1(c.id);
  perform private.wm_column_assert_edit_v1(c.id);
  v:=public.work_board_validate_column_value(i.board_id,c.id,p_value);
  if capture_history then
    if c.system_key is not null then
      before_value:=case c.system_key when 'title' then to_jsonb(i.title) when 'status' then to_jsonb(i.status)
        when 'assignee' then to_jsonb(i.assignee_id::text) when 'due_date' then to_jsonb(i.due_date::text)
        when 'notes' then to_jsonb(i.notes) end;
    else
      select value into before_value from public.work_board_item_values where item_id=i.id and column_id=c.id for update;
    end if;
  end if;

  if c.system_key is not null then
    t:=case when v is null then null else v#>>'{}' end;
    case c.system_key
      when 'title' then
        if t is null or char_length(t) not between 1 and 240 then raise exception 'Item name must contain 1-240 characters'; end if;
        update public.work_board_items set title=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(title) into after_value;
      when 'status' then
        update public.work_board_items set status=t,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(status) into after_value;
      when 'assignee' then
        u:=case when t is null then null else t::uuid end;
        update public.work_board_items set assignee_id=u,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(assignee_id::text) into after_value;
      when 'due_date' then
        d:=case when t is null then null else t::date end;
        update public.work_board_items set due_date=d,updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(due_date::text) into after_value;
      when 'notes' then
        update public.work_board_items set notes=coalesce(t,''),updated_by=auth.uid(),updated_at=now() where id=i.id returning to_jsonb(notes) into after_value;
    end case;
  else
    if v is null then
      delete from public.work_board_item_values where item_id=i.id and column_id=c.id;
    else
      insert into public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
      values(i.id,c.id,v,auth.uid(),now())
      on conflict(item_id,column_id) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=now()
      returning value into after_value;
    end if;
  end if;
  update public.work_boards set updated_at=now(),updated_by=auth.uid() where id=i.board_id;
  audit_payload:=jsonb_build_object('column_id',c.id,'column_name',c.name,'column_key',c.column_key);
  if capture_history then
    audit_payload:=audit_payload||private.wm_board_edit_history_payload_v1(i.board_id,i.group_id,before_value,after_value);
  end if;
  perform public.work_board_log(i.board_id,'item.cell_updated','Item column updated','item',i.id::text,audit_payload);
end $function$;


CREATE FUNCTION public.wm_board_column_access_read_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_mode text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; a uuid[];
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM TRUE
 OR p_mode IS NULL OR p_mode NOT IN ('edit','view')
 OR NOT private.wm_column_access_target_v1(p_board_id,p_column_id) THEN
  RAISE EXCEPTION 'Column access policy read denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id;
 IF p_mode='edit' AND c.data_type='status' THEN RAISE EXCEPTION 'Use existing Status editing policy' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN
  RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 IF p_mode='view' THEN SELECT allowed_user_ids INTO a FROM private.wm_status_view_acl_v1 WHERE column_id=p_column_id;
 ELSE SELECT allowed_user_ids INTO a FROM private.wm_column_edit_acl_v1 WHERE column_id=p_column_id; END IF;
 RETURN jsonb_build_object('board_id',b.id,'column_id',p_column_id,'mode',p_mode,'updated_at',b.updated_at,
 'supported',private.wm_status_view_eligible_v1(b.id) OR a IS NOT NULL,'restricted',a IS NOT NULL,'allowed_user_ids',a);
END $$;
CREATE FUNCTION public.wm_board_column_access_set_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_mode text,p_allowed_user_ids uuid[]) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; actor uuid:=auth.uid(); a uuid[]; r jsonb;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM TRUE
 OR NOT private.wm_column_access_target_v1(p_board_id,p_column_id)
 OR p_mode IS NULL OR p_mode NOT IN ('edit','view') THEN
  RAISE EXCEPTION 'Column access policy write denied' USING ERRCODE='42501'; END IF;
 IF p_mode='view' THEN
  r:=private.wm_status_view_policy_set_v1(p_board_id,p_column_id,p_expected_updated_at,p_allowed_user_ids);
  RETURN (r-'view_restriction_supported')||jsonb_build_object('mode','view','supported',true);
 END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board_id,true);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE NOWAIT;
 IF b.updated_at IS DISTINCT FROM p_expected_updated_at OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 IF NOT private.wm_column_access_target_v1(p_board_id,p_column_id) OR c.data_type='status'
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'Column access policy write denied' USING ERRCODE='42501'; END IF;
 IF p_allowed_user_ids IS NULL THEN DELETE FROM private.wm_column_edit_acl_v1 WHERE column_id=p_column_id;
 ELSE
  IF NOT private.wm_status_view_eligible_v1(b.id) THEN RAISE EXCEPTION 'Column restrictions unavailable on this board' USING ERRCODE='42501'; END IF;
  IF cardinality(p_allowed_user_ids)>500 OR array_position(p_allowed_user_ids,NULL) IS NOT NULL
   OR EXISTS(SELECT 1 FROM unnest(p_allowed_user_ids) x WHERE NOT EXISTS(
     SELECT 1 FROM public.work_board_members m JOIN public.profiles p ON p.id=m.user_id
      JOIN public.workspace_members wm ON wm.user_id=m.user_id AND wm.workspace_id=b.workspace_id AND wm.active
      WHERE m.board_id=b.id AND m.user_id=x AND m.role IN ('owner','editor') AND p.status='active')) THEN
   RAISE EXCEPTION 'Only active board editors may be selected' USING ERRCODE='42501'; END IF;
  a:=ARRAY(SELECT DISTINCT x FROM unnest(p_allowed_user_ids) x ORDER BY x);
  INSERT INTO private.wm_column_edit_acl_v1(column_id,board_id,allowed_user_ids,changed_by)
   VALUES(c.id,b.id,a,actor) ON CONFLICT(column_id) DO UPDATE SET allowed_user_ids=excluded.allowed_user_ids,
   changed_by=excluded.changed_by,changed_at=clock_timestamp();
 END IF;
 PERFORM public.work_board_log(b.id,'column.updated',CASE WHEN p_allowed_user_ids IS NULL THEN 'Column editing restriction removed' ELSE 'Column editing access updated' END,
 'column',c.id::text,jsonb_build_object('editing_restricted',p_allowed_user_ids IS NOT NULL));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=b.id RETURNING * INTO b;
 RETURN jsonb_build_object('board_id',b.id,'column_id',c.id,'mode',p_mode,'updated_at',b.updated_at,'supported',true,
  'restricted',p_allowed_user_ids IS NOT NULL,'allowed_user_ids',a);
END $$;


CREATE FUNCTION public.wm_board_column_access_indicators_v1(p_board_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb; eligible boolean; manager boolean; editor boolean;
BEGIN
 IF auth.uid() IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM TRUE
 OR private.wm_status_policy_ordinary_v1(p_board_id) IS DISTINCT FROM TRUE THEN
  RAISE EXCEPTION 'Column indicators access denied' USING ERRCODE='42501'; END IF;
 eligible:=private.wm_status_view_eligible_v1(p_board_id);
 manager:=public.work_board_access(p_board_id,'manage') IS TRUE;
 editor:=public.work_board_access(p_board_id,'edit') IS TRUE;
 SELECT jsonb_build_object('board_id',b.id,'updated_at',b.updated_at,'column_access_version',1,
 'rows',coalesce((SELECT jsonb_agg(jsonb_build_object('column_id',c.id,'required',coalesce(s.required,false),
 'editing_restricted',a.column_id IS NOT NULL OR s.edit_allowed_user_ids IS NOT NULL,
 'view_restricted',v.column_id IS NOT NULL,
 'editing_allowed',editor AND private.wm_column_can_edit_v1(c.id) AND
 (s.edit_allowed_user_ids IS NULL OR manager OR auth.uid()=ANY(s.edit_allowed_user_ids)),
 'access_supported',eligible OR a.column_id IS NOT NULL OR v.column_id IS NOT NULL,
 'duplicate_supported',eligible AND a.column_id IS NULL AND v.column_id IS NULL AND
 (c.data_type<>'status' OR (NOT private.wm_status_view_active_v1(b.id) AND NOT private.wm_column_edit_active_v1(b.id))))
 ORDER BY c.id) FROM public.work_board_columns c
 LEFT JOIN private.wm_status_policy_v1 s ON s.column_id=c.id AND s.board_id=b.id
 LEFT JOIN private.wm_status_view_acl_v1 v ON v.column_id=c.id AND v.board_id=b.id
 LEFT JOIN private.wm_column_edit_acl_v1 a ON a.column_id=c.id AND a.board_id=b.id
 WHERE c.board_id=b.id AND c.data_type IN ('text','long_text','number','status','dropdown','date','people','checkbox','url','email','timeline') AND c.system_key IS NULL AND NOT c.required
 AND (c.column_key LIKE 'custom:%' OR left(c.column_key,7)='custom_')
 AND coalesce(c.config->'item_id_v1','false'::jsonb)<>'true'::jsonb AND private.wm_status_can_view_v1(c.id)), '[]'::jsonb))
 INTO result FROM public.work_boards b WHERE b.id=p_board_id;
 RETURN result;
END $$;


CREATE FUNCTION public.wm_board_column_duplicate_v1(p_board_id uuid,p_column_id uuid,p_expected_updated_at timestamptz,p_with_values boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; actor uuid:=auth.uid();
 new_id uuid; nm text; suffix text; n int:=1; value_rows int:=0; ref_rows int:=0;
BEGIN
 IF actor IS NULL OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
 OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE
 OR private.wm_status_view_eligible_v1(p_board_id) IS DISTINCT FROM TRUE
 OR NOT private.wm_column_access_target_v1(p_board_id,p_column_id) OR p_with_values IS NULL THEN
  RAISE EXCEPTION 'Column duplication denied' USING ERRCODE='42501'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended(p_board_id::text,0)) THEN RAISE EXCEPTION 'Board busy; refresh' USING ERRCODE='PT409'; END IF;
 PERFORM private.wm_status_policy_lock_v1(p_board_id,true);
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE NOWAIT;
 IF b.updated_at IS DISTINCT FROM p_expected_updated_at OR p_expected_updated_at IS NULL THEN RAISE EXCEPTION 'Board changed; refresh' USING ERRCODE='PT409'; END IF;
 IF public.work_board_access(p_board_id,'manage') IS DISTINCT FROM TRUE OR NOT private.wm_status_view_eligible_v1(b.id)
 OR NOT private.wm_column_access_target_v1(b.id,p_column_id) THEN RAISE EXCEPTION 'Column duplication denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=b.id FOR UPDATE NOWAIT;
 IF c.data_type='status' OR private.wm_column_governed_v1(c.id) THEN RAISE EXCEPTION 'Use Status operation or remove source column restrictions before duplicating' USING ERRCODE='42501'; END IF;
 IF private.wm_r143c_board_has_recovery_v1(b.id) THEN RAISE EXCEPTION 'Restore recovered groups before duplicating columns' USING ERRCODE='PT409'; END IF;
 IF (SELECT count(*) FROM public.work_board_columns WHERE board_id=b.id)>=30 OR (SELECT count(*) FROM public.work_board_items WHERE board_id=b.id)>5000 THEN
  RAISE EXCEPTION 'Board exceeds interactive duplication limit (30 columns or 5000 items)' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.work_board_items WHERE board_id=b.id ORDER BY id FOR UPDATE NOWAIT;
 PERFORM 1 FROM public.work_board_groups WHERE board_id=b.id ORDER BY id FOR SHARE NOWAIT;
 IF EXISTS(SELECT 1 FROM public.work_board_item_values x LEFT JOIN public.work_board_items i ON i.id=x.item_id
 WHERE x.column_id=c.id AND i.board_id IS DISTINCT FROM b.id)
 OR EXISTS(SELECT 1 FROM public.work_board_import_extended_refs x LEFT JOIN public.work_board_items i ON i.id=x.item_id
 WHERE x.column_id=c.id AND (i.board_id IS DISTINCT FROM b.id OR x.board_id IS DISTINCT FROM b.id)) THEN
  RAISE EXCEPTION 'Foreign item reference found; duplication denied' USING ERRCODE='22023'; END IF;
 LOOP
  suffix:=CASE WHEN n=1 THEN ' copy' ELSE ' copy '||n::text END;
  nm:=left(c.name,80-length(suffix))||suffix;
  EXIT WHEN NOT EXISTS(SELECT 1 FROM public.work_board_columns WHERE board_id=b.id AND lower(name)=lower(nm));
  n:=n+1; IF n>100 THEN RAISE EXCEPTION 'No available copy name' USING ERRCODE='PT409'; END IF;
 END LOOP;
 INSERT INTO public.work_board_columns(board_id,column_key,name,data_type,position,config,visible,created_by,updated_by)
 VALUES(b.id,'custom:'||gen_random_uuid()::text,nm,c.data_type,(SELECT coalesce(max(position),-1)+1 FROM public.work_board_columns WHERE board_id=b.id),c.config,c.visible,actor,actor)
 RETURNING id INTO new_id;
 IF p_with_values THEN
  INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by,updated_at)
   SELECT x.item_id,new_id,x.value,actor,clock_timestamp() FROM public.work_board_item_values x WHERE x.column_id=c.id;
  GET DIAGNOSTICS value_rows=ROW_COUNT;
  INSERT INTO public.work_board_import_extended_refs(board_id,item_id,column_id,content,updated_by,updated_at)
   SELECT b.id,x.item_id,new_id,x.content,actor,clock_timestamp() FROM public.work_board_import_extended_refs x WHERE x.column_id=c.id;
  GET DIAGNOSTICS ref_rows=ROW_COUNT;
 END IF;
 PERFORM public.work_board_log(b.id,'column.duplicated','Column duplicated','column',new_id::text,jsonb_build_object('source_column_id',c.id,'value_rows',value_rows,'reference_rows',ref_rows,'with_values',p_with_values));
 UPDATE public.work_boards SET updated_at=clock_timestamp(),updated_by=actor WHERE id=b.id RETURNING * INTO b;
 RETURN jsonb_build_object('board_id',b.id,'source_column_id',c.id,'column_id',new_id,'data_type',c.data_type,'name',nm,'with_values',p_with_values,'value_rows',value_rows,'reference_rows',ref_rows,'updated_at',b.updated_at);
END $$;
REVOKE ALL ON FUNCTION public.wm_board_column_access_read_v1(uuid,uuid,timestamptz,text),public.wm_board_column_access_set_v1(uuid,uuid,timestamptz,text,uuid[]),public.wm_board_column_access_indicators_v1(uuid),public.wm_board_column_duplicate_v1(uuid,uuid,timestamptz,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_access_read_v1(uuid,uuid,timestamptz,text),public.wm_board_column_access_set_v1(uuid,uuid,timestamptz,text,uuid[]),public.wm_board_column_access_indicators_v1(uuid),public.wm_board_column_duplicate_v1(uuid,uuid,timestamptz,boolean) TO authenticated;
