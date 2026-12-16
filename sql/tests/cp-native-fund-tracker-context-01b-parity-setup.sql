CREATE TABLE public.work_boards(id uuid PRIMARY KEY,workspace_id uuid,name text,description text,status text,archived_at timestamptz,trashed_at timestamptz,created_at timestamptz,updated_at timestamptz);
CREATE TABLE public.work_board_groups(id uuid,board_id uuid,title text,position integer,accent_color text);
CREATE TABLE public.work_board_columns(id uuid,board_id uuid,column_key text,name text,data_type text,system_key text,position integer,visible boolean,required boolean,config jsonb);
INSERT INTO public.work_boards(id,workspace_id,name,description,status) VALUES
 ('f36da8fe-8d9d-4629-9938-12533cb3ca39','00000000-0000-4000-8000-000000000001',
  'Fund Released Tracker','[APSYNTRA:MODULE:frt:v1]','active');