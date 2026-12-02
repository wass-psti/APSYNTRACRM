-- CP-TT-CRM-02A.8 disposable-only canonical native application board shells.
-- Reconstructs the eight existing canonical board identities required by
-- CP-NATIVE-APP-ACCESS-01. The existing TradeLink board is restored separately.
-- Board/group/column configuration metadata is copied; no board items, files,
-- updates, attendance rows, funding, FuelTrack or FuelTrans records are imported.
-- Every created_by/updated_by reference uses the synthetic replay administrator.
BEGIN;

DO $native_board_preflight$
BEGIN
 IF EXISTS (SELECT 1 FROM public.work_boards WHERE id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid,
   'e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,
   '991d8263-fc7d-49f0-9207-387edd51d299'::uuid,
   'd1593528-36a6-4644-82f9-58873d3c136b'::uuid,
   '8219a2a9-be85-479e-af0c-e4a399495f58'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_groups WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid,
   'e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,
   '991d8263-fc7d-49f0-9207-387edd51d299'::uuid,
   'd1593528-36a6-4644-82f9-58873d3c136b'::uuid,
   '8219a2a9-be85-479e-af0c-e4a399495f58'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_columns WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid,
   'e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,
   '991d8263-fc7d-49f0-9207-387edd51d299'::uuid,
   'd1593528-36a6-4644-82f9-58873d3c136b'::uuid,
   '8219a2a9-be85-479e-af0c-e4a399495f58'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_items WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid,
   'e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid,
   '991d8263-fc7d-49f0-9207-387edd51d299'::uuid,
   'd1593528-36a6-4644-82f9-58873d3c136b'::uuid,
   '8219a2a9-be85-479e-af0c-e4a399495f58'::uuid))
 THEN RAISE EXCEPTION 'Canonical native board fixture requires three unused board identities'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id='10000000-0000-4000-8000-000000000001'::uuid AND status='active')
 THEN RAISE EXCEPTION 'Canonical native board fixture requires the synthetic bootstrap profile'; END IF;
END;
$native_board_preflight$;

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('7af78b3f-67bf-4600-9aa1-9006d19d486e','00000000-0000-4000-8000-000000000001','FuelTrack+ v3','[APSYNTRA:MODULE:fueltrack:v1] Fuel operations and reconciliation records. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('f36da8fe-8d9d-4629-9938-12533cb3ca39','00000000-0000-4000-8000-000000000001','Fund Released Tracker','[APSYNTRA:MODULE:frt:v1] Funding request and release lifecycle. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('46bf4ee7-368a-4c35-842c-8593ea1f6ac3','00000000-0000-4000-8000-000000000001','TimeTracker Attendance','[APSYNTRA:MODULE:timetracker:v1] Attendance summaries under restricted domain authorization. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('b520cefe-6abb-446a-abec-ae5589329a99','00000000-0000-4000-8000-000000000001','FuelTrans Standalone','[APSYNTRA:MODULE:fueltrans:v1] Fuel transfer dispatch and delivery references. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('e761b849-f144-4ad2-a418-af9e68b5cc58','00000000-0000-4000-8000-000000000001','Toolbox Issues','[APSYNTRA:MODULE:toolbox:v1] Toolbox incident and resolution records. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('991d8263-fc7d-49f0-9207-387edd51d299','00000000-0000-4000-8000-000000000001','APS AIMS','[APSYNTRA:MODULE:aims:v1] Inspection and audit management references. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('d1593528-36a6-4644-82f9-58873d3c136b','00000000-0000-4000-8000-000000000001','Employee Evaluation','[APSYNTRA:MODULE:evaluation:v1] Evaluation workflow reference and review periods. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00',NULL,NULL);

INSERT INTO public.work_boards(id,workspace_id,name,description,status,created_by,updated_by,created_at,updated_at,archived_at,trashed_at)
VALUES('8219a2a9-be85-479e-af0c-e4a399495f58','00000000-0000-4000-8000-000000000001','Charter Navigator','[APSYNTRA:MODULE:charter:v1] Charter assignment and operations reference. Domain records are not imported by provisioning.','active','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00',NULL,NULL);

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('180e7ed3-08e8-451a-bc46-fd5b9e54e366','7af78b3f-67bf-4600-9aa1-9006d19d486e','Main group',0,'2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('6dfe5462-5b96-4e21-b1ca-0842c34a3d7c','f36da8fe-8d9d-4629-9938-12533cb3ca39','Main group',0,'2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('8d43c020-e50f-4173-a98e-27b6de99bf2f','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','Main group',0,'2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00','#5b7cfa'),
('d0224e2b-20c0-41a3-90f0-046aad545191','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','Main Group II',1,'2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00','#7c5ce7');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('2c55fa3d-6c4f-4596-9684-9d00644c2c2b','b520cefe-6abb-446a-abec-ae5589329a99','Main group',0,'2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES('8ed63e29-769b-4043-bb30-42f9bba2fba8','e761b849-f144-4ad2-a418-af9e68b5cc58','Main group',0,'2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES('33cf4f2d-9088-475f-be9f-256b8f04d2b8','991d8263-fc7d-49f0-9207-387edd51d299','Main group',0,'2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES('b6642691-5801-4654-9452-d705c82034cc','d1593528-36a6-4644-82f9-58873d3c136b','Main group',0,'2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES('174ce8d2-6ee2-42ba-8b85-4437e3bab117','8219a2a9-be85-479e-af0c-e4a399495f58','Main group',0,'2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00','#5b7cfa');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES ('b58ed359-8a5a-4f70-98ba-180dfaf8ca35','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_cd75cd40ec694bf29d1a25399a83d58c','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('dda8e3c9-f8ce-417f-8dba-d71f5e5f5460','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_23253ea6edeb4ad3b572c8a2ba87f00d','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('919db9c8-d902-4430-80a2-630ee8f7ad12','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_44278930d7c544ec99a2f0a833e48ae8','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('fe481798-e8df-48f9-9a53-b31fae241a35','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_cc935765147444f7b33e4d9af6e658af','Fuel Event Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('676c1fb7-9096-4194-a008-037cadcbfb9e','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_cbdc22b31de545d3a05b3bd2bb471ce3','Event Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('5096de5c-0d3a-4727-9bf9-12b9f60d4de1','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_4c87b907eaf74259b17e1bcc452063d7','Quantity Liters','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('40fdffef-8b9c-42cb-ae69-42d1f7b2e8a2','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_06dd6f497fb24bd3aaada35806fb6574','Reconcile Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00'),
('db98b2bf-3e36-429c-a248-442423f545e4','7af78b3f-67bf-4600-9aa1-9006d19d486e','col_42145a440d1544549ab70aa5c4613712','Pump Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES ('af309aef-76d7-4ccb-aee7-2f35ef818f8e','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_026d5a1476c04829be40d787ae040171','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('403f1a70-1c1d-4d5d-9322-7c3b908acbf1','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_e4a47759441f40d9b40f7bf316197322','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('7eb8896d-4404-4718-9b6a-d92698550612','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_12ba2857b50b42c381fddf79729e4c7c','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('8aa77d9a-1108-4b2c-bcca-9e2ccf4713df','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_55d8004ed781426a96bc2267257f43d3','Release Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('61475dd6-2155-46b8-b94e-8f51cceffab4','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_5a894ec10d5f41d7b800bb25e35e9e04','Request Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('0267ceee-2739-4db2-b8da-9710b9bdf7e2','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_4702e3b35bd542a0b5a9ffdd872efa09','Release Stage','text',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('f5e57da3-1cd8-4011-a3f8-51ae699d6052','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_61a783c151384db7bf5ed25bad75a0fa','Approval Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00'),
('2c45f71d-fd25-4bf0-97e6-56c6bc3dc6bf','f36da8fe-8d9d-4629-9938-12533cb3ca39','col_5c9267c2f9d74cafb896de637e1555b1','Project Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES ('a71de5c5-d1c4-42ee-9be4-fed064497173','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_4113ead725704392a4b9b53cb6c743e5','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('8c16fedf-19af-4389-a8cf-d1a7f632987c','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_3d1c57d6ce454e0d87db38744749d887','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('09750b46-9f51-4d63-8e53-ff9a008d383d','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_eae839176fdd45719ec000e273c1fe30','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('f27eaea9-e92d-4e51-992a-e8ba4cb9624d','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_091537f1ce8c4c07896a104585e0bfcf','Attendance Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('75e70d49-a086-40df-81de-d9c4b1178c5d','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_33bc001783584e53b31437ba241b2f87','Attendance Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('8503a751-ed60-4761-8c76-b2a33740c587','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_14b2635185dd4093b64733b86616c860','Hours Total','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('40d4e6f2-13d9-4d3a-bbf5-48fd69dd0694','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_9117651cb71c4592930439a5a6427b9c','Attendance Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00'),
('f3121a75-507f-4888-b4a5-610fdf6652d2','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','col_894eb22a0df84c6b827c7b6b1dbe7900','Shift Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES
('f89fb7f8-676a-4e0a-8faa-09887f30ebea','b520cefe-6abb-446a-abec-ae5589329a99','col_631b71f040bf40baa6817773f26ac771','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('20c9532a-e873-4a69-8922-57725b8be609','b520cefe-6abb-446a-abec-ae5589329a99','col_afaa710170444650ab960d1bbae209cc','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('d59a9b67-d3e2-43b4-986b-830876e75e18','b520cefe-6abb-446a-abec-ae5589329a99','col_7dbe85f2d7f348ccbeced19398fe7b76','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('0cab3cc9-5ac8-465d-80e9-f5dea5f0775b','b520cefe-6abb-446a-abec-ae5589329a99','col_56bbed2c0415410a93b176415370fa0a','Transaction Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('3ea6a050-6ea7-42ac-98bc-dc9a9f77340c','b520cefe-6abb-446a-abec-ae5589329a99','col_9294fd1183f44abc9f5a5bbaf3c557c5','Fuel Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('bb64e90c-6371-4d8f-91f2-5bcca735f9ec','b520cefe-6abb-446a-abec-ae5589329a99','col_8883d3d06c484ad999ab0a80997f166f','Volume Liters','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('35f1e75b-3664-4534-87c7-21077a8d8505','b520cefe-6abb-446a-abec-ae5589329a99','col_876764b4665b447fb01ddf9c67c9c9b0','Dispatch Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00'),
('65b52258-3ae9-49c4-a85d-f67befa505a8','b520cefe-6abb-446a-abec-ae5589329a99','col_17f858b07e184c0f877d16805536f9d9','Client Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES
('42737df8-5abf-4409-b123-cef90b6d60a2','e761b849-f144-4ad2-a418-af9e68b5cc58','col_ac1c7e3312f8406ab97a513e2a682a14','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('9be1ea6d-8529-4a2c-8801-183515de83f1','e761b849-f144-4ad2-a418-af9e68b5cc58','col_b7c0ab8a326e40f083a6f33801a91f42','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('0b59e638-3b52-4002-a699-9f8a8f2f271d','e761b849-f144-4ad2-a418-af9e68b5cc58','col_9d9980d588364f788595712bbc930f10','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('e930ae41-ae5a-4bb8-a5b9-0a140f5cd0ab','e761b849-f144-4ad2-a418-af9e68b5cc58','col_7d670a37c0c34898bf082498c66f7f1f','Issue Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('a8647213-2c21-4a95-9571-8050a1e24622','e761b849-f144-4ad2-a418-af9e68b5cc58','col_d00db6968415464f9af0c52b8d57764e','Reported Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('afa7990f-3709-4780-8c0a-5d1cf9b6f70d','e761b849-f144-4ad2-a418-af9e68b5cc58','col_31115f8df7dd4cc5b584f61ab268d278','Priority','text',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('71363ff4-b27c-448a-bd72-225a65ba8a7b','e761b849-f144-4ad2-a418-af9e68b5cc58','col_cf86147559f841deb973915fbf13b42b','Resolution Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00'),
('c2a82d64-1d41-4759-a652-3ac633f5b1a8','e761b849-f144-4ad2-a418-af9e68b5cc58','col_1fee9285003a4687bcd762d4748ff2fa','Project Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:05.271424+00:00','2026-10-30T06:10:57.46451+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES
('88127f81-0570-45ab-a288-d1eca318c865','991d8263-fc7d-49f0-9207-387edd51d299','col_6b79aa934fc142f6a79dd425592b6631','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('5376f1c5-2775-4ec2-adc2-55882ffeb201','991d8263-fc7d-49f0-9207-387edd51d299','col_12b9e8ed572449e0aab7dfca905a3749','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('37ff96fa-58a2-4f19-88a4-be8c17098270','991d8263-fc7d-49f0-9207-387edd51d299','col_1d2a4cd1699148c4b02a4d1ac24ee453','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('91cd7616-fb7a-4e7e-b757-819be82455bc','991d8263-fc7d-49f0-9207-387edd51d299','col_ddc3d49afcba4454b9ce56450559f896','Inspection Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('505940ad-f39e-47ce-a46d-de71f3ac1f24','991d8263-fc7d-49f0-9207-387edd51d299','col_2f87a4a7fd574e46865a2136bfd4aa0a','Inspection Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('de8201a0-f88e-447a-b047-46ee53016068','991d8263-fc7d-49f0-9207-387edd51d299','col_d2e0da65dc644ceb8d793dad8c37f0ee','Finding Count','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('301b2273-c4aa-44d5-a2dd-d5226017ce26','991d8263-fc7d-49f0-9207-387edd51d299','col_ade04a67236243cbaa890d4d5a5668a9','Audit Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00'),
('bfdc30dd-72e1-41f7-867f-4f8b4a8e8cdc','991d8263-fc7d-49f0-9207-387edd51d299','col_7a4207bdf5594d86b93af7d46599588e','Site Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:13.605585+00:00','2026-10-30T06:11:26.827729+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES
('546c39ab-3e79-4f40-8d63-a44dc44074fb','d1593528-36a6-4644-82f9-58873d3c136b','col_2ce6ca6b7bfc4b17a536902b226d0459','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('2edaaf2f-e6f9-4e92-95fd-7010ce674422','d1593528-36a6-4644-82f9-58873d3c136b','col_b485cc2ba1594deb9c62e2debee30274','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('7f4185ac-631e-440e-af40-727b5a768adb','d1593528-36a6-4644-82f9-58873d3c136b','col_2c330cd672db4556b522f6828be92d57','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('63149839-e7a3-4ca8-9cfa-888b4009169c','d1593528-36a6-4644-82f9-58873d3c136b','col_f5993c060d5c474d92d5c64234305413','Evaluation Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('b240b20b-faf1-4313-98c6-c3e6b8f1ab84','d1593528-36a6-4644-82f9-58873d3c136b','col_55ddb9dff5734ab3889e2228aba3b677','Review Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('937460b9-ecc0-490e-b7e8-c92cd50975bb','d1593528-36a6-4644-82f9-58873d3c136b','col_f493f7782ad746fe8a5e2ceb5d1e4aae','Review Phase','text',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('4b369151-44e4-4f8d-af13-19e8b8ea3863','d1593528-36a6-4644-82f9-58873d3c136b','col_03109f272a6b4eceb111f7adfe732d10','Approval Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00'),
('1593cde2-8a8c-46a4-aa88-b3b680523c58','d1593528-36a6-4644-82f9-58873d3c136b','col_87641ec619a9445d8bfec6b31b1582ca','Period Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:11.860537+00:00','2026-10-30T06:11:19.639783+00:00');

INSERT INTO public.work_board_columns(id,board_id,column_key,name,data_type,system_key,position,visible,required,config,created_by,updated_by,created_at,updated_at)
VALUES
('710f73ce-51d2-4c49-9560-f9155d8a5bef','8219a2a9-be85-479e-af0c-e4a399495f58','col_75ab0f9af6e544598aeff3bbddab267c','Source Record ID','text',NULL,0,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('8fa3e378-2c63-4961-b3c9-f3499d824ca3','8219a2a9-be85-479e-af0c-e4a399495f58','col_15c7d5b634d04a8591019a82215c102a','Source Revision','number',NULL,1,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('eb6962fe-0f50-47d5-a421-b3aeb028ba9c','8219a2a9-be85-479e-af0c-e4a399495f58','col_e3d9d149be23450d9b664165e563b3e4','Sync State','status',NULL,2,true,false,'{"labels":[{"id":"status_7c6c2e5d48ab37a007cb","name":"Pending","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_f6dbc93312ac2dd66d39","name":"Synchronized","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_981f1875779561e79585","name":"Conflict","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_c89b33f8b3f6f452ef6f","name":"Restricted","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_7c6c2e5d48ab37a007cb"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('44082c7d-1518-45f7-a206-9099c8500023','8219a2a9-be85-479e-af0c-e4a399495f58','col_eeda2b6ddc144d30b8e136f096281775','Charter Ref','text',NULL,3,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('c13a7597-955a-4064-bc1b-b17f93c002d2','8219a2a9-be85-479e-af0c-e4a399495f58','col_b6f44139c20542d98c43b67439e6dbd5','Charter Date','date',NULL,4,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('47c714af-66b9-4db5-b2ab-76a23c5e1241','8219a2a9-be85-479e-af0c-e4a399495f58','col_900e7564a508455381eb0598ab569848','Duration Days','number',NULL,5,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('223e314a-d83a-4745-8a81-b148e717b9f8','8219a2a9-be85-479e-af0c-e4a399495f58','col_c15033dc1a874aa9bd96348e28faee42','Charter Status','status',NULL,6,true,false,'{"labels":[{"id":"status_3552a178172ba2c296a4","name":"Not started","color":"#7f8a9a","active":true,"position":0,"description":""},{"id":"status_9214b4e4460fcdb9f3a3","name":"In progress","color":"#4f7df3","active":true,"position":1,"description":""},{"id":"status_61326117ed4a9ddf3f75","name":"Blocked","color":"#e64f70","active":true,"position":2,"description":""},{"id":"status_6b2ded51d81a4403d8a4","name":"Done","color":"#23b784","active":true,"position":3,"description":""}],"default_label_id":"status_3552a178172ba2c296a4"}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00'),
('5d3e5c4b-c7b1-4fa4-b7ff-886e0d432277','8219a2a9-be85-479e-af0c-e4a399495f58','col_7ba1df9619ac488ba68f128ee9aab8dd','Vessel Ref','text',NULL,7,true,false,'{}'::jsonb,'10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','2026-10-30T05:40:12.685013+00:00','2026-10-30T06:11:23.195561+00:00');

-- Temporary prerequisite for the intervening historical TradeLink projection
-- verification migration. The helper is removed again before the registered
-- shared-document migration creates it with its production grants.
CREATE FUNCTION private.tl03_can_view_documents(p_board_id uuid)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''
AS $view$
DECLARE
 v_actor uuid:=auth.uid();
BEGIN
 IF v_actor IS NULL
  OR p_board_id IS DISTINCT FROM '264ca40d-6e4a-4e4f-97e6-3bd77c97cd88'::uuid
  OR private.wm_board_config_session_active() IS DISTINCT FROM TRUE
  OR public.has_module_access('tradelink',v_actor) IS DISTINCT FROM TRUE
 THEN
  RETURN false;
 END IF;

 RETURN EXISTS(
  SELECT 1
  FROM auth.users u
  JOIN public.profiles p ON p.id=u.id
  JOIN public.work_boards b ON b.id=p_board_id
  JOIN public.workspace_members wm
   ON wm.user_id=v_actor AND wm.workspace_id=b.workspace_id AND wm.active IS TRUE
  WHERE u.id=v_actor AND u.email_confirmed_at IS NOT NULL
   AND p.status='active'
   AND b.workspace_id=public.current_workspace_id(v_actor)
   AND b.name='TradeLink' AND b.status='active'
   AND b.archived_at IS NULL AND b.trashed_at IS NULL
   AND b.description LIKE '[APSYNTRA:MODULE:tradelink:v1]%'
 );
END;
$view$;

DO $native_board_postflight$
BEGIN
 IF (SELECT count(*) FROM public.work_boards WHERE id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='Toolbox Issues' AND description LIKE '[APSYNTRA:MODULE:toolbox:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_files WHERE board_id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_updates WHERE board_id='e761b849-f144-4ad2-a418-af9e68b5cc58'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: Toolbox Issues';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='APS AIMS' AND description LIKE '[APSYNTRA:MODULE:aims:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_files WHERE board_id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_updates WHERE board_id='991d8263-fc7d-49f0-9207-387edd51d299'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: APS AIMS';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='Employee Evaluation' AND description LIKE '[APSYNTRA:MODULE:evaluation:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_files WHERE board_id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_updates WHERE board_id='d1593528-36a6-4644-82f9-58873d3c136b'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: Employee Evaluation';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='Charter Navigator' AND description LIKE '[APSYNTRA:MODULE:charter:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_files WHERE board_id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid)<>0
 OR (SELECT count(*) FROM public.work_board_item_updates WHERE board_id='8219a2a9-be85-479e-af0c-e4a399495f58'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: Charter Navigator';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='FuelTrans Standalone' AND description LIKE '[APSYNTRA:MODULE:fueltrans:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: FuelTrans Standalone';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='FuelTrack+ v3' AND description LIKE '[APSYNTRA:MODULE:fueltrack:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: FuelTrack+ v3';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='Fund Released Tracker' AND description LIKE '[APSYNTRA:MODULE:frt:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: Fund Released Tracker';
 END IF;
 IF (SELECT count(*) FROM public.work_boards WHERE id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='TimeTracker Attendance' AND description LIKE '[APSYNTRA:MODULE:timetracker:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid)<>2
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: TimeTracker Attendance';
 END IF;
END;
$native_board_postflight$;

COMMIT;