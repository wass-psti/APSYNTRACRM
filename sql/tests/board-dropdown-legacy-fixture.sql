-- Only for blank disposable PostgreSQL after COL01+CONFIG01 setup.
ALTER TABLE public.work_board_items ADD COLUMN group_id uuid, ADD COLUMN title text DEFAULT 'Fixture item',
 ADD COLUMN assignee_id uuid, ADD COLUMN due_date date, ADD COLUMN notes text DEFAULT '',
 ADD COLUMN updated_by uuid, ADD COLUMN updated_at timestamptz DEFAULT now();
CREATE TABLE public.work_board_groups(id uuid PRIMARY KEY, board_id uuid NOT NULL, title text);
CREATE TABLE private.wm_r143_group_recovery_v2(group_id uuid PRIMARY KEY, board_id uuid NOT NULL);
CREATE FUNCTION private.wm_r142_ordinary_board_v1(bid uuid,cap text) RETURNS boolean
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT public.work_board_access(bid,cap) $$;
INSERT INTO public.work_board_groups VALUES
 ('90000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','Active'),
 ('90000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001','Recovered');
UPDATE public.work_boards SET name='Disposable Dropdown QA' WHERE id='30000000-0000-4000-8000-000000000001';
UPDATE public.work_board_items SET group_id='90000000-0000-4000-8000-000000000001' WHERE id='40000000-0000-4000-8000-000000000001';
INSERT INTO public.work_board_items(id,board_id,group_id,title) VALUES
 ('40000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','Recovered item');
INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,config,created_by,updated_by)
 VALUES('80000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','custom:dropdown','Dropdown','dropdown',
 '{"options":["Option 1","Option 2"]}','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001');
INSERT INTO public.work_board_item_values(item_id,column_id,value,updated_by) VALUES
 ('40000000-0000-4000-8000-000000000003','80000000-0000-4000-8000-000000000001','["Option 1"]','20000000-0000-4000-8000-000000000001');
INSERT INTO private.wm_r143_group_recovery_v2 VALUES
 ('90000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001');
