-- CP-TT-CRM-02A.8 disposable canonical TradeLink board fixture.
-- Reconstructs the verified production board shell only: one active board,
-- its existing main group and eight legacy columns. No board items, domain
-- documents, memberships, real user IDs, or production records are copied.
BEGIN;

DO $fixture$
DECLARE
  v_board uuid := '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid;
  v_workspace uuid := '00000000-0000-4000-8000-000000000001'::uuid;
  v_actor uuid := '10000000-0000-4000-8000-000000000001'::uuid;
  v_created timestamptz := '2026-10-30 05:40:08.764449+00'::timestamptz;
BEGIN
  IF EXISTS (SELECT 1 FROM public.work_boards WHERE id=v_board)
     OR EXISTS (SELECT 1 FROM public.work_board_groups WHERE board_id=v_board)
     OR EXISTS (SELECT 1 FROM public.work_board_columns WHERE board_id=v_board)
     OR EXISTS (SELECT 1 FROM public.work_board_items WHERE board_id=v_board)
  THEN
    RAISE EXCEPTION 'Canonical TradeLink replay fixture requires an unused board identity';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id=v_actor AND status='active'
  ) THEN
    RAISE EXCEPTION 'Canonical TradeLink replay fixture requires the synthetic bootstrap profile';
  END IF;

  INSERT INTO public.work_boards(
    id,workspace_id,name,description,status,created_by,updated_by,
    created_at,updated_at,archived_at,trashed_at
  )
  VALUES(
    v_board,v_workspace,'TradeLink',
    '[APSYNTRA:MODULE:tradelink:v1] Trading, sourcing and procurement references. Domain records are not imported by provisioning.',
    'active',v_actor,v_actor,v_created,v_created,NULL,NULL
  );

  INSERT INTO public.work_board_groups(
    id,board_id,title,position,created_at,updated_at,accent_color
  )
  VALUES(
    '867aeecd-ea67-4e2f-aec7-1207e2ebe20f'::uuid,
    v_board,'Main group',0,v_created,v_created,'#5b7cfa'
  );

  INSERT INTO public.work_board_columns(
    id,board_id,column_key,name,data_type,system_key,position,
    visible,required,config,created_by,updated_by,created_at,updated_at
  )
  VALUES
  ('dc8d995f-19c1-483e-891d-9197a75dd211',v_board,'col_65455f868b6c45d0a1d1dcbe288f3fb4','Source Record ID','text',NULL,0,true,false,'{}',v_actor,v_actor,v_created,v_created),
  ('2b6dcd64-534e-4d7d-834a-a1f9b15a1afa',v_board,'col_6dd52b6400724932a6b5f842707a5671','Source Revision','number',NULL,1,true,false,'{}',v_actor,v_actor,v_created,v_created),
  ('8efac8d0-d22e-450a-95f0-f25ab4803907',v_board,'col_423c25331a1944cb9e893e9e9df7f3d3','Sync State','status',NULL,2,true,false,
   '{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,
   v_actor,v_actor,v_created,v_created),
  ('3ac7ee35-3551-4449-bd75-17255417acc2',v_board,'col_bb689bb7aa374ba39a8566111a88fe4f','Trade Ref','text',NULL,3,true,false,'{}',v_actor,v_actor,v_created,v_created),
  ('cd94b434-6816-4daa-8249-05e249b0b8be',v_board,'col_288b74a1f77c4f598662ebb14b9b597d','Trade Date','date',NULL,4,true,false,'{}',v_actor,v_actor,v_created,v_created),
  ('e4aa1eb7-ace6-449d-bf23-7de3c354a9da',v_board,'col_2356a41935974281a07e906c08180d1e','Request Stage','text',NULL,5,true,false,'{}',v_actor,v_actor,v_created,v_created),
  ('99e67ad7-d214-40a3-bd9f-478dfca34974',v_board,'col_02eebc19ac5b4db0a296546a00699163','Trade Status','status',NULL,6,true,false,
   '{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,
   v_actor,v_actor,v_created,v_created),
  ('4bd96eb9-99fa-49fc-abfa-3713c664413f',v_board,'col_b232f99d207d41fe9433822b1dbd0c9d','Partner Ref','text',NULL,7,true,false,'{}',v_actor,v_actor,v_created,v_created);

  IF (SELECT count(*) FROM public.work_boards WHERE id=v_board AND workspace_id=v_workspace
       AND name='TradeLink' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL
       AND description LIKE '[APSYNTRA:MODULE:tradelink:v1]%') <> 1
     OR (SELECT count(*) FROM public.work_board_groups WHERE board_id=v_board) <> 1
     OR (SELECT count(*) FROM public.work_board_columns WHERE board_id=v_board) <> 8
     OR (SELECT count(*) FROM public.work_board_items WHERE board_id=v_board) <> 0
     OR to_regclass('public.tradelink_documents') IS NOT NULL
     OR to_regclass('public.tradelink_document_events') IS NOT NULL
  THEN
    RAISE EXCEPTION 'Canonical TradeLink replay fixture failed exact board/group/column/zero-item assertions';
  END IF;
END;
$fixture$;

COMMIT;
