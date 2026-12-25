-- CP-FT-UI-28 disposable setup (PostgreSQL 16, NOT production). Then run 20261225040000_cp_ft_decals_ptu_and_l2_seed.sql (twice to check re-runs) and the -acceptance file.
CREATE SCHEMA private;
CREATE TABLE public.workspaces(id uuid primary key);
CREATE TABLE public.profiles(id uuid primary key, display_name text, email text, status text);
CREATE TABLE public.workspace_members(workspace_id uuid, user_id uuid, active boolean);
CREATE TABLE public.fueltrans_memberships(workspace_id uuid, user_id uuid, role text, client_code text, enabled boolean, status text, display_name text, email text, created_at timestamptz, updated_at timestamptz, unique(workspace_id,user_id));
CREATE TABLE private.fueltrans_stations(id uuid primary key);
CREATE TABLE private.fueltrans_station_documents(id uuid primary key default gen_random_uuid(), station_id uuid, kind text not null check (kind in ('deployment','permit')),
 mime text check (mime is null or mime in ('application/pdf','image/png','image/jpeg','image/webp')), link text);
INSERT INTO public.profiles VALUES ('d551ff6b-f770-49e1-be95-463b0408ba40','Raymund Roy M. Perez','r@x','active');
INSERT INTO public.workspace_members VALUES ('00000000-0000-4000-8000-000000000001','d551ff6b-f770-49e1-be95-463b0408ba40',true);
INSERT INTO public.fueltrans_memberships(workspace_id,user_id,role,enabled,status) VALUES ('00000000-0000-4000-8000-000000000001','d551ff6b-f770-49e1-be95-463b0408ba40','viewer',true,'active');
INSERT INTO private.fueltrans_station_documents(kind,mime) VALUES ('permit','application/pdf');
