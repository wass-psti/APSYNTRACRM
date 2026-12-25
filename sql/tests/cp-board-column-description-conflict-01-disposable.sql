\set ON_ERROR_STOP on
-- DISPOSABLE ONLY: exact installed target definitions; minimal signed Board scope stand-ins.
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'disposable-password';
GRANT authenticated,anon TO authenticator;
CREATE SCHEMA auth;
CREATE SCHEMA private;
CREATE TABLE public.work_boards(id uuid PRIMARY KEY,name text NOT NULL,status text NOT NULL,description text DEFAULT '',updated_at timestamptz,updated_by uuid);
CREATE TABLE public.work_board_columns(id uuid PRIMARY KEY,board_id uuid REFERENCES public.work_boards,system_key text,required boolean DEFAULT false,column_key text,visible boolean DEFAULT true);
CREATE TABLE private.wm_column_descriptions(column_id uuid PRIMARY KEY REFERENCES public.work_board_columns,description text NOT NULL);
CREATE TABLE private.fixture_members(board_id uuid,user_id uuid,role text,active boolean DEFAULT true,PRIMARY KEY(board_id,user_id));
CREATE TABLE private.fixture_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,board_id uuid,event text,entity_id text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT (NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
$$;
CREATE FUNCTION private.wm_board_config_session_active() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.fixture_members m WHERE m.user_id=auth.uid() AND m.active)
$$;
CREATE FUNCTION public.work_board_access(p_board_id uuid,p_required text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM private.fixture_members m WHERE m.board_id=p_board_id AND m.user_id=auth.uid() AND m.active AND (p_required='view' OR m.role='owner'))
$$;
CREATE FUNCTION private.wm_board_is_protected(p_board_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$ SELECT false $$;
CREATE FUNCTION public.work_board_log(p_board_id uuid,p_event text,p_description text,p_entity text,p_entity_id text,p_payload jsonb)
 RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO private.fixture_audit(board_id,event,entity_id) VALUES(p_board_id,p_event,p_entity_id)
$$;
CREATE OR REPLACE FUNCTION public.wm_board_column_description(p_board_id uuid, p_column_id uuid, p_expected_updated_at timestamp with time zone, p_action text, p_description text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE; c public.work_board_columns%ROWTYPE; v_text text; v_previous text;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board management denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save') THEN RAISE EXCEPTION 'Invalid description action' USING ERRCODE='22023'; END IF;
 IF p_action='save' THEN SELECT * INTO b FROM public.work_boards WHERE id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO b FROM public.work_boards WHERE id=p_board_id; END IF;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') OR public.work_board_access(p_board_id,'manage') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before editing' USING ERRCODE='40001'; END IF;
 IF p_action='save' THEN SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id FOR UPDATE;
 ELSE SELECT * INTO c FROM public.work_board_columns WHERE id=p_column_id AND board_id=p_board_id; END IF;
 IF c.id IS NULL OR c.system_key IS NOT NULL OR c.required OR NOT (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_') THEN RAISE EXCEPTION 'Protected or missing custom column' USING ERRCODE='42501'; END IF;
 SELECT description INTO v_previous FROM private.wm_column_descriptions WHERE column_id=c.id;
 v_previous:=coalesce(v_previous,'');v_text:=v_previous;
 IF p_action='save' THEN
  IF p_description IS NULL OR pg_catalog.char_length(p_description)>500 THEN RAISE EXCEPTION 'Description must be 500 characters or fewer' USING ERRCODE='22023'; END IF;
  v_text:=p_description;
  IF v_text IS DISTINCT FROM v_previous THEN
   IF v_text='' THEN DELETE FROM private.wm_column_descriptions WHERE column_id=c.id;
   ELSE INSERT INTO private.wm_column_descriptions(column_id,description) VALUES(c.id,v_text) ON CONFLICT(column_id) DO UPDATE SET description=excluded.description; END IF;
   PERFORM public.work_board_log(p_board_id,'column.updated','Column description updated','column',c.id::text,pg_catalog.jsonb_build_object('description_changed',true));
   UPDATE public.work_boards SET updated_by=auth.uid(),updated_at=pg_catalog.clock_timestamp() WHERE id=p_board_id RETURNING updated_at INTO b.updated_at;
  END IF;
 END IF;
 RETURN pg_catalog.jsonb_build_object('board_id',p_board_id,'column_id',c.id,'action',p_action,'description',v_text,'updated_at',b.updated_at);
END; $function$
;

CREATE OR REPLACE FUNCTION public.wm_board_column_descriptions_read(p_board_id uuid, p_expected_updated_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE b public.work_boards%ROWTYPE; v_descriptions jsonb;
BEGIN
 IF private.wm_board_config_session_active() IS DISTINCT FROM true OR public.work_board_access(p_board_id,'view') IS DISTINCT FROM true THEN RAISE EXCEPTION 'Board view denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO b FROM public.work_boards WHERE id=p_board_id;
 IF b.id IS NULL OR b.status<>'active' OR private.wm_board_is_protected(b.id) OR b.description ~* '^\[APSYNTRA:MODULE:' OR b.name IN ('APSYNTRA QA','FuelTrans Standalone','Tool Traceability','Toolbox Issues','Fund Released Tracker','FuelTrack+ v3','TradeLink','TimeTracker Attendance','Order Intake','Employee Evaluation','Charter Navigator','APS AIMS','Material Request Hub') THEN RAISE EXCEPTION 'Only authorized ordinary active boards are supported' USING ERRCODE='42501'; END IF;
 IF p_expected_updated_at IS NULL OR b.updated_at IS DISTINCT FROM p_expected_updated_at THEN RAISE EXCEPTION 'Board changed; refresh before reading descriptions' USING ERRCODE='40001'; END IF;
 SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('column_id',c.id,'description',d.description) ORDER BY c.id),'[]'::jsonb) INTO v_descriptions
 FROM public.work_board_columns c JOIN private.wm_column_descriptions d ON d.column_id=c.id
 WHERE c.board_id=b.id AND c.visible IS DISTINCT FROM false AND c.system_key IS NULL AND NOT c.required AND (c.column_key LIKE 'custom:%' OR pg_catalog.left(c.column_key,7)='custom_');
 RETURN pg_catalog.jsonb_build_object('board_id',b.id,'descriptions',v_descriptions);
END; $function$
;

REVOKE ALL ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text),public.wm_board_column_descriptions_read(uuid,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.wm_board_column_description(uuid,uuid,timestamptz,text,text),public.wm_board_column_descriptions_read(uuid,timestamptz) TO authenticated;
GRANT USAGE ON SCHEMA public TO authenticated,anon;
INSERT INTO public.work_boards(id,name,status,updated_at) VALUES
 ('11111111-1111-4111-8111-111111111111','QA Ordinary Board','active','2026-12-25T12:00:00Z'),
 ('22222222-2222-4222-8222-222222222222','Foreign QA Board','active','2026-12-25T12:00:00Z');
INSERT INTO public.work_board_columns(id,board_id,column_key) VALUES
 ('33333333-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','custom:description'),
 ('44444444-4444-4444-8444-444444444444','22222222-2222-4222-8222-222222222222','custom:foreign');
INSERT INTO private.wm_column_descriptions VALUES('33333333-3333-4333-8333-333333333333','Before conflict'),('44444444-4444-4444-8444-444444444444','Foreign record');
INSERT INTO private.fixture_members VALUES
 ('11111111-1111-4111-8111-111111111111','55555555-5555-4555-8555-555555555555','owner',true),
 ('11111111-1111-4111-8111-111111111111','66666666-6666-4666-8666-666666666666','viewer',true),
 ('11111111-1111-4111-8111-111111111111','77777777-7777-4777-8777-777777777777','owner',false);
-- Snapshot exact bodies and catalog metadata before candidate activation.
CREATE TABLE private.fixture_original_functions AS
 SELECT oid,proname,pg_get_functiondef(oid) AS definition,proacl::text AS acl,provolatile,prosecdef,proconfig::text config
 FROM pg_proc WHERE oid IN ('public.wm_board_column_description(uuid,uuid,timestamptz,text,text)'::regprocedure,'public.wm_board_column_descriptions_read(uuid,timestamptz)'::regprocedure);
