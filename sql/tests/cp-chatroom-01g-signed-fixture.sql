-- ONLY for a new disposable Supabase instance, before installing the exact Chatroom SQL.
-- Real auth.uid() and realtime.send()/topic() are provided by Supabase, not redefined.
CREATE SCHEMA IF NOT EXISTS private;
CREATE SCHEMA IF NOT EXISTS dda;
CREATE TABLE public.profiles(id uuid PRIMARY KEY,display_name text,status text NOT NULL);
CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,PRIMARY KEY(workspace_id,user_id));
CREATE TABLE dda.department(workspace_id uuid,id text,name text,PRIMARY KEY(workspace_id,id));
CREATE TABLE dda.person(workspace_id uuid,id uuid,name text,department_id text,position text,company text,employee_id text,is_head boolean,PRIMARY KEY(workspace_id,id));
CREATE FUNCTION dda.require_actor(p_workspace uuid) RETURNS uuid LANGUAGE plpgsql STABLE AS $$
BEGIN
  IF auth.uid() IS NULL OR p_workspace IS DISTINCT FROM '00000000-0000-4000-8000-000000000001'::uuid THEN
    RAISE EXCEPTION 'Signed fixture context required' USING ERRCODE='42501';
  END IF;
  RETURN auth.uid();
END $$;
-- Populate synthetic CRM identities only for actual local Auth signups.
CREATE FUNCTION private.call_fixture_enroll() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  INSERT INTO public.profiles VALUES(NEW.id,'Disposable caller','active');
  INSERT INTO public.workspace_members VALUES('00000000-0000-4000-8000-000000000001',NEW.id,true);
  RETURN NEW;
END $$;
CREATE TRIGGER call_fixture_enroll AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.call_fixture_enroll();
