-- CP-INTRACOM-NATIVE-01A.1: exactly 35 ordinary department posting memberships.
-- No moderator, group-moderator, HR, or reporting grants are created.
do $migration$
declare
  v_workspace uuid := '00000000-0000-4000-8000-000000000001';
  v_approved_count integer;
  v_unique_count integer;
  v_matched_count integer;
  v_inserted_count integer;
begin
  select count(*), count(distinct user_id)
    into v_approved_count, v_unique_count
  from (values
    ('5cf07aa5-835e-4ab8-9b37-bd4b702f6ed3'::uuid,'ENG'::text),
('fca0a7ae-3f5a-45ae-969b-f005d8dee9df'::uuid,'ENG'::text),
('926b1ff4-b15a-4d30-81bb-129f60303ffe'::uuid,'ENG'::text),
('af6d01f7-1add-4cf9-a511-3189f04bf28a'::uuid,'ENG'::text),
('073911bb-562d-44cd-b43d-057d03d82d59'::uuid,'ENG'::text),
('1f37753a-ee3b-449d-a580-e5936a715fcf'::uuid,'ENG'::text),
('c1e23ec5-fc60-4ba2-ad54-972c9f9ac6d7'::uuid,'ENG'::text),
('d8b0d34a-bec3-45ff-a3da-03c0deb99160'::uuid,'ENG'::text),
('c491609a-bc5e-40f8-9c69-12c48cc5932e'::uuid,'ENG'::text),
('b9a1ede9-a351-466f-99ec-457f8e3e9dde'::uuid,'ENG'::text),
('7128969d-07a1-4e03-a1f9-dca1d2dcafab'::uuid,'ENG'::text),
('9960198c-b18b-43bb-a70b-a2e829daa1b6'::uuid,'ENG'::text),
('e28bd2b9-5bcd-4c47-b7c5-376d0b7c0735'::uuid,'ENG'::text),
('d515f065-5800-4944-a388-c745baca802a'::uuid,'ENG'::text),
('1028f4ae-0888-42b5-ae52-7710046beef0'::uuid,'ENG'::text),
('cc3d49ed-9fb0-4ecd-a559-637ff4e13c0e'::uuid,'ENG'::text),
('5655922e-bb42-45e4-bf8b-348a0bf77f3a'::uuid,'ENG'::text),
('0a32e14c-348f-43bf-a7ec-b880090769de'::uuid,'ENG'::text),
('d551ff6b-f770-49e1-be95-463b0408ba40'::uuid,'ENG'::text),
('19812e91-f9bc-413f-8fe0-92d5d61a2ca8'::uuid,'ENG'::text),
('a4cc2186-e8c3-4cda-93fb-86f695151323'::uuid,'ENG'::text),
('8a0ccfec-9e1a-44bc-b5aa-fcdcc72ca111'::uuid,'FIN'::text),
('1874ac88-0705-4a45-8313-1c5309df499b'::uuid,'FIN'::text),
('9f9e5a4f-c633-4217-b201-b62fd81a9ee4'::uuid,'FIN'::text),
('df04e803-faed-4ee1-bf9b-4e32884e90a4'::uuid,'GA'::text),
('8e548572-f0b7-49c8-b6e7-f504296aad10'::uuid,'IT'::text),
('ae31268e-e244-4717-bd16-349417a2cec5'::uuid,'IT'::text),
('95ec40f1-5cf7-4b0c-86e2-c00a9a00a1af'::uuid,'IT'::text),
('6e219b9a-dbec-4900-8c29-bd7abd9065ef'::uuid,'ML'::text),
('5d3547d5-f8c1-426d-bd7b-46b67ab834c9'::uuid,'ML'::text),
('88d7c05b-11e1-4ac1-88cd-f57b7f24c368'::uuid,'ML'::text),
('8756bf44-65b0-40bb-a4bd-070bbb342048'::uuid,'ML'::text),
('e2839e41-0d35-476c-9e96-e474b0b70115'::uuid,'ML'::text),
('119edeed-b85c-4349-9d89-11b323ca8509'::uuid,'SALES'::text),
('cccd15ae-9aad-4010-9028-9a46ebb6f394'::uuid,'SALES'::text)
  ) as approved(user_id, department_id);

  if v_approved_count <> 35 or v_unique_count <> 35 then
    raise exception 'Approved INTRACOM roster must contain exactly 35 unique identities; got % rows and % unique users',
      v_approved_count, v_unique_count;
  end if;

  if exists (select 1 from intracom.department_grant where workspace_id=v_workspace)
     or exists (select 1 from intracom.group_grant where workspace_id=v_workspace) then
    raise exception 'INTRACOM workspace already has grants; refusing to overwrite existing authority';
  end if;

  select count(*) into v_matched_count
  from (values
    ('5cf07aa5-835e-4ab8-9b37-bd4b702f6ed3'::uuid,'ENG'::text),
('fca0a7ae-3f5a-45ae-969b-f005d8dee9df'::uuid,'ENG'::text),
('926b1ff4-b15a-4d30-81bb-129f60303ffe'::uuid,'ENG'::text),
('af6d01f7-1add-4cf9-a511-3189f04bf28a'::uuid,'ENG'::text),
('073911bb-562d-44cd-b43d-057d03d82d59'::uuid,'ENG'::text),
('1f37753a-ee3b-449d-a580-e5936a715fcf'::uuid,'ENG'::text),
('c1e23ec5-fc60-4ba2-ad54-972c9f9ac6d7'::uuid,'ENG'::text),
('d8b0d34a-bec3-45ff-a3da-03c0deb99160'::uuid,'ENG'::text),
('c491609a-bc5e-40f8-9c69-12c48cc5932e'::uuid,'ENG'::text),
('b9a1ede9-a351-466f-99ec-457f8e3e9dde'::uuid,'ENG'::text),
('7128969d-07a1-4e03-a1f9-dca1d2dcafab'::uuid,'ENG'::text),
('9960198c-b18b-43bb-a70b-a2e829daa1b6'::uuid,'ENG'::text),
('e28bd2b9-5bcd-4c47-b7c5-376d0b7c0735'::uuid,'ENG'::text),
('d515f065-5800-4944-a388-c745baca802a'::uuid,'ENG'::text),
('1028f4ae-0888-42b5-ae52-7710046beef0'::uuid,'ENG'::text),
('cc3d49ed-9fb0-4ecd-a559-637ff4e13c0e'::uuid,'ENG'::text),
('5655922e-bb42-45e4-bf8b-348a0bf77f3a'::uuid,'ENG'::text),
('0a32e14c-348f-43bf-a7ec-b880090769de'::uuid,'ENG'::text),
('d551ff6b-f770-49e1-be95-463b0408ba40'::uuid,'ENG'::text),
('19812e91-f9bc-413f-8fe0-92d5d61a2ca8'::uuid,'ENG'::text),
('a4cc2186-e8c3-4cda-93fb-86f695151323'::uuid,'ENG'::text),
('8a0ccfec-9e1a-44bc-b5aa-fcdcc72ca111'::uuid,'FIN'::text),
('1874ac88-0705-4a45-8313-1c5309df499b'::uuid,'FIN'::text),
('9f9e5a4f-c633-4217-b201-b62fd81a9ee4'::uuid,'FIN'::text),
('df04e803-faed-4ee1-bf9b-4e32884e90a4'::uuid,'GA'::text),
('8e548572-f0b7-49c8-b6e7-f504296aad10'::uuid,'IT'::text),
('ae31268e-e244-4717-bd16-349417a2cec5'::uuid,'IT'::text),
('95ec40f1-5cf7-4b0c-86e2-c00a9a00a1af'::uuid,'IT'::text),
('6e219b9a-dbec-4900-8c29-bd7abd9065ef'::uuid,'ML'::text),
('5d3547d5-f8c1-426d-bd7b-46b67ab834c9'::uuid,'ML'::text),
('88d7c05b-11e1-4ac1-88cd-f57b7f24c368'::uuid,'ML'::text),
('8756bf44-65b0-40bb-a4bd-070bbb342048'::uuid,'ML'::text),
('e2839e41-0d35-476c-9e96-e474b0b70115'::uuid,'ML'::text),
('119edeed-b85c-4349-9d89-11b323ca8509'::uuid,'SALES'::text),
('cccd15ae-9aad-4010-9028-9a46ebb6f394'::uuid,'SALES'::text)
  ) as approved(user_id, department_id)
  join intracom.directory_people p
    on p.workspace_id=v_workspace
   and p.id=approved.user_id
   and p.department_id=approved.department_id
  where approved.department_id in ('ENG','FIN','GA','IT','ML','SALES');

  if v_matched_count <> 35 then
    raise exception 'Approved INTRACOM roster no longer matches the authoritative directory: % of 35 identities matched',
      v_matched_count;
  end if;

  insert into intracom.department_grant
    (workspace_id,user_id,department_id,can_post,can_moderate)
  select v_workspace, approved.user_id, approved.department_id, true, false
  from (values
    ('5cf07aa5-835e-4ab8-9b37-bd4b702f6ed3'::uuid,'ENG'::text),
('fca0a7ae-3f5a-45ae-969b-f005d8dee9df'::uuid,'ENG'::text),
('926b1ff4-b15a-4d30-81bb-129f60303ffe'::uuid,'ENG'::text),
('af6d01f7-1add-4cf9-a511-3189f04bf28a'::uuid,'ENG'::text),
('073911bb-562d-44cd-b43d-057d03d82d59'::uuid,'ENG'::text),
('1f37753a-ee3b-449d-a580-e5936a715fcf'::uuid,'ENG'::text),
('c1e23ec5-fc60-4ba2-ad54-972c9f9ac6d7'::uuid,'ENG'::text),
('d8b0d34a-bec3-45ff-a3da-03c0deb99160'::uuid,'ENG'::text),
('c491609a-bc5e-40f8-9c69-12c48cc5932e'::uuid,'ENG'::text),
('b9a1ede9-a351-466f-99ec-457f8e3e9dde'::uuid,'ENG'::text),
('7128969d-07a1-4e03-a1f9-dca1d2dcafab'::uuid,'ENG'::text),
('9960198c-b18b-43bb-a70b-a2e829daa1b6'::uuid,'ENG'::text),
('e28bd2b9-5bcd-4c47-b7c5-376d0b7c0735'::uuid,'ENG'::text),
('d515f065-5800-4944-a388-c745baca802a'::uuid,'ENG'::text),
('1028f4ae-0888-42b5-ae52-7710046beef0'::uuid,'ENG'::text),
('cc3d49ed-9fb0-4ecd-a559-637ff4e13c0e'::uuid,'ENG'::text),
('5655922e-bb42-45e4-bf8b-348a0bf77f3a'::uuid,'ENG'::text),
('0a32e14c-348f-43bf-a7ec-b880090769de'::uuid,'ENG'::text),
('d551ff6b-f770-49e1-be95-463b0408ba40'::uuid,'ENG'::text),
('19812e91-f9bc-413f-8fe0-92d5d61a2ca8'::uuid,'ENG'::text),
('a4cc2186-e8c3-4cda-93fb-86f695151323'::uuid,'ENG'::text),
('8a0ccfec-9e1a-44bc-b5aa-fcdcc72ca111'::uuid,'FIN'::text),
('1874ac88-0705-4a45-8313-1c5309df499b'::uuid,'FIN'::text),
('9f9e5a4f-c633-4217-b201-b62fd81a9ee4'::uuid,'FIN'::text),
('df04e803-faed-4ee1-bf9b-4e32884e90a4'::uuid,'GA'::text),
('8e548572-f0b7-49c8-b6e7-f504296aad10'::uuid,'IT'::text),
('ae31268e-e244-4717-bd16-349417a2cec5'::uuid,'IT'::text),
('95ec40f1-5cf7-4b0c-86e2-c00a9a00a1af'::uuid,'IT'::text),
('6e219b9a-dbec-4900-8c29-bd7abd9065ef'::uuid,'ML'::text),
('5d3547d5-f8c1-426d-bd7b-46b67ab834c9'::uuid,'ML'::text),
('88d7c05b-11e1-4ac1-88cd-f57b7f24c368'::uuid,'ML'::text),
('8756bf44-65b0-40bb-a4bd-070bbb342048'::uuid,'ML'::text),
('e2839e41-0d35-476c-9e96-e474b0b70115'::uuid,'ML'::text),
('119edeed-b85c-4349-9d89-11b323ca8509'::uuid,'SALES'::text),
('cccd15ae-9aad-4010-9028-9a46ebb6f394'::uuid,'SALES'::text)
  ) as approved(user_id, department_id)
  join intracom.directory_people p
    on p.workspace_id=v_workspace
   and p.id=approved.user_id
   and p.department_id=approved.department_id;

  get diagnostics v_inserted_count = row_count;
  if v_inserted_count <> 35 then
    raise exception 'Expected to insert exactly 35 ordinary posting grants; inserted %',
      v_inserted_count;
  end if;

  if exists (
    select 1 from intracom.department_grant
    where workspace_id=v_workspace and (not can_post or can_moderate)
  ) then
    raise exception 'Ordinary posting grants must have can_post=true and can_moderate=false';
  end if;

  if exists (select 1 from intracom.group_grant where workspace_id=v_workspace) then
    raise exception 'Group moderator or reporting grants are not part of CP-INTRACOM-NATIVE-01A.1';
  end if;
end
$migration$;
