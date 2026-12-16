-- Empty disposable PostgreSQL database only.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
CREATE FUNCTION private.fueltrans_crm_access(uuid,text) RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT $1::text=current_setting('test.workspace',true) AND $2='edit'
     AND current_setting('test.edit',true)='true' $$;
CREATE FUNCTION private.fueltrans_current_client(uuid) RETURNS text LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('test.client',true),'') $$;
CREATE TABLE private.fueltrans_stations(workspace_id uuid,network text,site_id text,name text,anydesk_password text,deployment jsonb);
INSERT INTO private.fueltrans_stations VALUES
 ('00000000-0000-4000-8000-000000000001','UNIOIL','U01','Unioil site','test-only-secret','{"private":"test"}'),
 ('00000000-0000-4000-8000-000000000001','ARAMCO','A01','Aramco site',null,'{}'),
 ('00000000-0000-4000-8000-000000000001','REPHIL','R01','Rephil site',null,'{}'),
 ('00000000-0000-4000-8000-000000000001','PETRON','P01','Petron site',null,'{}'),
 ('00000000-0000-4000-8000-000000000002','UNIOIL','U02','Other workspace site',null,'{}');
