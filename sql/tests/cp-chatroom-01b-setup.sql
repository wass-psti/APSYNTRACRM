-- Isolated PostgreSQL test fixture; never execute against production.
DO $$ BEGIN
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
END $$;
CREATE SCHEMA private;
CREATE SCHEMA dda;
CREATE SCHEMA auth;
CREATE SCHEMA realtime;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,status text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE dda.department(workspace_id uuid,id text,name text,PRIMARY KEY(workspace_id,id));
CREATE TABLE dda.person(workspace_id uuid,id uuid,name text,department_id text,position text,company text,employee_id text,is_head boolean,PRIMARY KEY(workspace_id,id));
CREATE TABLE realtime.messages(id bigint GENERATED ALWAYS AS IDENTITY,topic text,extension text,event text,payload jsonb,private boolean);
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('app.test_actor',true),'')::uuid $$;
CREATE FUNCTION dda.require_actor(p_workspace uuid) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF auth.uid() IS NULL OR p_workspace IS DISTINCT FROM nullif(current_setting('app.test_workspace',true),'')::uuid THEN
    RAISE EXCEPTION 'Signed test context required' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
END $$;
CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_setting('app.test_topic',true) $$;
CREATE FUNCTION realtime.send(payload jsonb,event text,topic text,private boolean)
RETURNS void LANGUAGE sql AS $$ INSERT INTO realtime.messages(topic,extension,event,payload,private)
 VALUES($3,'broadcast',$2,$1,$4) $$;
GRANT USAGE ON SCHEMA realtime TO authenticated;
GRANT SELECT ON realtime.messages TO authenticated;
INSERT INTO public.profiles VALUES
 ('20000000-0000-4000-8000-000000000001','Alpha','active'),
 ('20000000-0000-4000-8000-000000000002','Bravo','active'),
 ('20000000-0000-4000-8000-000000000003','Same name','active'),
 ('20000000-0000-4000-8000-000000000004','Same name','disabled'),
 ('20000000-0000-4000-8000-000000000005','No membership','active');
INSERT INTO public.workspace_members SELECT '00000000-0000-4000-8000-000000000001',id,true
 FROM public.profiles WHERE id<>'20000000-0000-4000-8000-000000000005';
INSERT INTO dda.department VALUES ('00000000-0000-4000-8000-000000000001','IT','IT');
INSERT INTO dda.person VALUES
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002','Bravo','IT','Engineer','WASS','B',false),
 ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','Same name','IT','Former','PSTI','D',false);
CREATE FUNCTION public.chatroom_test_assert(ok boolean,description text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'FAIL: %',description; END IF; END $$;
