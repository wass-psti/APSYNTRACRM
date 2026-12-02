-- CP-TT-CRM-02A.8 disposable-only canonical native application board shells.
-- Reconstructs the four existing canonical board identities required by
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
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_groups WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_columns WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid))
 OR EXISTS (SELECT 1 FROM public.work_board_items WHERE board_id IN (
   '46bf4ee7-368a-4c35-842c-8593ea1f6ac3'::uuid,
   'f36da8fe-8d9d-4629-9938-12533cb3ca39'::uuid,
   '7af78b3f-67bf-4600-9aa1-9006d19d486e'::uuid,
   'b520cefe-6abb-446a-abec-ae5589329a99'::uuid))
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

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('180e7ed3-08e8-451a-bc46-fd5b9e54e366','7af78b3f-67bf-4600-9aa1-9006d19d486e','Main group',0,'2026-10-30T05:40:07.705257+00:00','2026-11-11T05:16:11.884127+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('6dfe5462-5b96-4e21-b1ca-0842c34a3d7c','f36da8fe-8d9d-4629-9938-12533cb3ca39','Main group',0,'2026-10-30T05:40:06.333435+00:00','2026-10-30T06:11:01.464229+00:00','#5b7cfa');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('8d43c020-e50f-4173-a98e-27b6de99bf2f','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','Main group',0,'2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00','#5b7cfa'),
('d0224e2b-20c0-41a3-90f0-046aad545191','46bf4ee7-368a-4c35-842c-8593ea1f6ac3','Main Group II',1,'2026-10-30T05:40:09.88255+00:00','2026-11-03T04:41:44.026405+00:00','#7c5ce7');

INSERT INTO public.work_board_groups(id,board_id,title,position,created_at,updated_at,accent_color)
VALUES ('2c55fa3d-6c4f-4596-9684-9d00644c2c2b','b520cefe-6abb-446a-abec-ae5589329a99','Main group',0,'2026-10-30T05:40:02.881495+00:00','2026-10-30T06:10:50.273541+00:00','#5b7cfa');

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

 IF (SELECT count(*) FROM public.work_boards WHERE id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid AND workspace_id='00000000-0000-4000-8000-000000000001'::uuid AND name='FuelTrans Standalone' AND description LIKE '[APSYNTRA:MODULE:fueltrans:v1]%' AND status='active' AND archived_at IS NULL AND trashed_at IS NULL)<>1
 OR (SELECT count(*) FROM public.work_board_groups WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>1
 OR (SELECT count(*) FROM public.work_board_columns WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>8
 OR (SELECT count(*) FROM public.work_board_items WHERE board_id='b520cefe-6abb-446a-abec-ae5589329a99'::uuid)<>0 THEN
  RAISE EXCEPTION 'Canonical native board historical shell failed: FuelTrans Standalone';
 END IF;
DO $native_board_postflight$
BEGIN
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