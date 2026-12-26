\set ON_ERROR_STOP on
-- Disposable only: exact installed group lifecycle RPC and scoped fixture stand-ins.
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'disposable-password';
GRANT authenticated,anon TO authenticator;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT (NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean);
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid,updated_at timestamptz,updated_by uuid);
CREATE TABLE public.work_board_members(board_id uuid,user_id uuid,role text,PRIMARY KEY(board_id,user_id));
CREATE TABLE public.work_board_groups(id uuid PRIMARY KEY,board_id uuid,title text,updated_at timestamptz);
CREATE TABLE public.work_board_items(id uuid PRIMARY KEY,group_id uuid,board_id uuid,archived_at timestamptz);
CREATE TABLE public.work_board_item_files(id uuid PRIMARY KEY,item_id uuid,board_id uuid,storage_path text);
CREATE TABLE public.work_board_item_values(item_id uuid,column_id uuid,value jsonb,updated_by uuid,updated_at timestamptz,PRIMARY KEY(item_id,column_id));
CREATE TABLE public.work_board_columns(id uuid PRIMARY KEY,board_id uuid,config jsonb);
CREATE TABLE public.work_board_item_updates(id bigint PRIMARY KEY,item_id uuid,board_id uuid);
CREATE TABLE public.work_board_import_extended_refs(item_id uuid,column_id uuid,board_id uuid);
CREATE TABLE private.wm_r143_group_recovery_v2(group_id uuid PRIMARY KEY,board_id uuid,status text,occurred_at timestamptz,actor_id uuid,item_count bigint);
CREATE TABLE private.wm_status_policy_v1(board_id uuid,column_id uuid,required boolean,allowed_label_ids text[],PRIMARY KEY(board_id,column_id));
CREATE TABLE private.wm_status_seed_v1(tx_id bigint,column_id uuid,PRIMARY KEY(tx_id,column_id));
CREATE TABLE private.fixture_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,board_id uuid,event text,entity_id text);
CREATE FUNCTION public.current_workspace_id(p_user uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT workspace_id FROM public.workspace_members WHERE user_id=p_user AND active LIMIT 1
$$;
CREATE FUNCTION private.wm_r142_ordinary_board_v1(p_board uuid,p_required text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_board_members m JOIN public.work_boards b ON b.id=m.board_id
 JOIN public.workspace_members w ON w.workspace_id=b.workspace_id AND w.user_id=m.user_id AND w.active
 JOIN public.profiles p ON p.id=m.user_id AND p.status='active'
 WHERE m.board_id=p_board AND m.user_id=auth.uid() AND (p_required='view' OR m.role='owner'))
$$;
CREATE FUNCTION private.wm_r143c_hidden_v1(p_group uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.wm_r143_group_recovery_v2 WHERE group_id=p_group)
$$;
CREATE FUNCTION private.wm_r143c_check_links_v1(p_group uuid) RETURNS void LANGUAGE sql STABLE AS $$ SELECT NULL::void $$;
CREATE FUNCTION public.work_board_log(p_board_id uuid,p_event text,p_description text,p_entity text,p_entity_id text,p_payload jsonb)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO private.fixture_audit(board_id,event,entity_id) VALUES(p_board_id,p_event,p_entity_id)
$$;
-- Only platform context is synthetic; both installed Status routines are real.
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.profiles WHERE id=auth.uid() AND status='active')
$$;
CREATE FUNCTION public.work_board_access(p_board uuid,p_required text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT private.wm_r142_ordinary_board_v1(p_board,p_required)
$$;
CREATE FUNCTION private.wm_status_policy_ordinary_v1(p_board uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.work_boards WHERE id=p_board)
$$;
CREATE OR REPLACE FUNCTION private.wm_status_policy_lock_v1(p_board uuid, p_exclusive boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 -- Dedicated, per-board lock: shared for ordinary writes, exclusive for settings/schema.
 IF NOT (CASE WHEN p_exclusive THEN pg_try_advisory_xact_lock(hashtextextended('apsyntra.status.policy:'||p_board::text,0))
 ELSE pg_try_advisory_xact_lock_shared(hashtextextended('apsyntra.status.policy:'||p_board::text,0)) END) THEN
  RAISE EXCEPTION 'Board is busy; refresh before retrying' USING ERRCODE='PT409';
 END IF;
END $function$
;

CREATE OR REPLACE FUNCTION private.wm_status_policy_seed_restored_group_v1(p_board uuid, p_group uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
END $function$
;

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
END $function$
;
REVOKE ALL ON FUNCTION public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint) TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated,anon;
INSERT INTO public.profiles VALUES
 ('55555555-5555-4555-8555-555555555555','active'),('66666666-6666-4666-8666-666666666666','active'),('77777777-7777-4777-8777-777777777777','inactive');
INSERT INTO public.workspace_members VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','55555555-5555-4555-8555-555555555555',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','66666666-6666-4666-8666-666666666666',true),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','77777777-7777-4777-8777-777777777777',false);
INSERT INTO public.work_boards VALUES ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-12-25T12:00:00Z',NULL);
INSERT INTO public.work_board_members VALUES
 ('11111111-1111-4111-8111-111111111111','55555555-5555-4555-8555-555555555555','owner'),
 ('11111111-1111-4111-8111-111111111111','66666666-6666-4666-8666-666666666666','viewer'),
 ('11111111-1111-4111-8111-111111111111','77777777-7777-4777-8777-777777777777','owner');
INSERT INTO public.work_board_groups VALUES
 ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','QA subject','2026-12-25T12:00:00Z'),
 ('44444444-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','QA keep','2026-12-25T12:00:00Z');
INSERT INTO public.work_board_items(id,group_id,board_id) VALUES
 ('88888888-8888-4888-8888-888888888888','33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111'),
 ('99999999-9999-4999-8999-999999999998','33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111');
INSERT INTO public.work_board_columns VALUES
 ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','{"default_label_id":"open","labels":[{"id":"open","active":true},{"id":"done","active":true}]}');
INSERT INTO private.wm_status_policy_v1 VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',true,ARRAY['open','done']);
INSERT INTO public.work_board_item_values(item_id,column_id,value) VALUES
 ('99999999-9999-4999-8999-999999999998','aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa','"done"');

CREATE TABLE private.fixture_original_functions AS
 SELECT oid,proname,pg_get_functiondef(oid) AS definition,proacl::text AS acl,provolatile,prosecdef,proconfig::text config
 FROM pg_proc WHERE oid='public.wm_r143_group_lifecycle_v2(uuid,uuid,uuid,timestamptz,text,bigint)'::regprocedure;
