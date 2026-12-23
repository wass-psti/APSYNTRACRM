-- CP-TT-CRM-02A.8 disposable-only Material Request Hub historical board shell.
-- Reconstructs the November 10 activation precondition: one board, one original
-- Main group, eight original columns, and zero board items.
-- Column identities/configuration come from read-only production catalog
-- metadata. No production item, sourcing row, private cell or user identity
-- is imported; created_by/updated_by use the existing synthetic replay actor.
BEGIN;

DO $mrh_fixture_preflight$
DECLARE
  v_actor uuid := '10000000-0000-4000-8000-000000000001'::uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM public.work_boards
             WHERE id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid)
     OR EXISTS (SELECT 1 FROM public.work_board_groups
                WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid)
     OR EXISTS (SELECT 1 FROM public.work_board_columns
                WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid)
     OR EXISTS (SELECT 1 FROM public.work_board_items
                WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid)
  THEN
    RAISE EXCEPTION 'Material Request Hub replay fixture requires an unused board identity';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id=v_actor AND status='active'
  ) THEN
    RAISE EXCEPTION 'Material Request Hub replay fixture requires the synthetic bootstrap profile';
  END IF;
END;
$mrh_fixture_preflight$;

INSERT INTO public.work_boards(
  id,workspace_id,name,description,status,created_by,updated_by,
  created_at,updated_at,archived_at,trashed_at
)
VALUES(
  '617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid,
  '00000000-0000-4000-8000-000000000001'::uuid,
  'Material Request Hub',
  '[APSYNTRA:MODULE:materials:v1] Materials request and inventory movement references. Domain records are not imported by provisioning.',
  'active',
  '10000000-0000-4000-8000-000000000001'::uuid,
  '10000000-0000-4000-8000-000000000001'::uuid,
  '2026-11-10 06:27:56+00'::timestamptz,
  '2026-11-10 06:27:56+00'::timestamptz,
  NULL,NULL
);

INSERT INTO public.work_board_groups(
  id,board_id,title,position,created_at,updated_at,accent_color
)
VALUES(
  '21566a87-b287-4a61-b521-bb233956e09e'::uuid,
  '617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid,
  'Main group',0,
  '2026-11-10 06:27:56+00'::timestamptz,
  '2026-11-10 06:27:56+00'::timestamptz,
  '#5b7cfa'
);

INSERT INTO public.work_board_columns(
  id,board_id,column_key,name,data_type,system_key,position,
  visible,required,config,created_by,updated_by,created_at,updated_at
)
VALUES
('a8e20b69-71ed-4525-8f53-135231183e7c','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_e08bf758e6e64f76b691c6587727cb23','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('84707de5-e067-46ae-90cf-2c4bdef99e8f','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_27408c08ecb04ee0890d511e41cffe89','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('7e90a13d-a58e-4f38-bdba-d217f2e1f161','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_f42a70a246af446f9ffdeb216ebf16bb','Sync State','status',NULL,2,true,false,
 '{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('32e48782-6af1-43d1-ba3e-d9f6a3eeb188','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_fa33781952c647b1bfd1f03e7e9cdec3','Request Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('1e3afc75-2462-4304-b98d-3cfed2b2ef52','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_06a3c906d5c14707891e53ad9def4215','Request Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('915dea1d-1020-4145-b92b-2d3e6c9e8d9d','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_dca08a7992654706b800fb45657cf0d5','Quantity','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('959770be-13d9-4721-bd6f-9f24c8643357','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_66b2d06945d040debb38e4c9dd0b310f','Approval Status','status',NULL,6,true,false,
 '{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,
 '10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00'),
('c401db79-d526-41f5-a626-0b27fb5be3f8','617c4c0f-e343-4b3b-8456-50d47dcbaf99','col_2b48add87c7f464e93d5d15a6792d9af','Stock Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-11-10 06:27:56+00','2026-11-10 06:27:56+00');

DO $mrh_fixture_postflight$
BEGIN
  IF (SELECT count(*) FROM public.work_boards
      WHERE id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid
        AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid
        AND name='Material Request Hub' AND status='active'
        AND archived_at IS NULL AND trashed_at IS NULL
        AND description LIKE '[APSYNTRA:MODULE:materials:v1]%') <> 1
     OR (SELECT count(*) FROM public.work_board_groups
         WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid
           AND id='21566a87-b287-4a61-b521-bb233956e09e'::uuid
           AND title='Main group' AND position=0) <> 1
     OR (SELECT count(*) FROM public.work_board_groups
         WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid) <> 1
     OR (SELECT count(*) FROM public.work_board_columns
         WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid) <> 8
     OR (SELECT count(*) FROM public.work_board_items
         WHERE board_id='617c4c0f-e343-4b3b-8456-50d47dcbaf99'::uuid) <> 0
  THEN
    RAISE EXCEPTION 'Material Request Hub historical shell did not match the November 10 activation baseline';
  END IF;
END;
$mrh_fixture_postflight$;

COMMIT;
