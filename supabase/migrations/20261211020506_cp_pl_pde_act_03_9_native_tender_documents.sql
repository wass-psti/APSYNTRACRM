-- CP-PL-PDE-ACT-03.9: inactive disposable qualification candidate.
-- Existing ACT-03 stays registered. No external runtime, S3 credentials, scanner or filesystem.
BEGIN;

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('project-leads-tender-documents','project-leads-tender-documents',false,5242880,
 ARRAY['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
ON CONFLICT (id) DO NOTHING;

-- Do not silently reuse a public or differently configured bucket.
DO $native$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='project-leads-tender-documents' AND public IS FALSE
   AND file_size_limit=5242880 AND allowed_mime_types @> ARRAY['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']::text[]
   AND cardinality(allowed_mime_types)=3) THEN RAISE EXCEPTION 'Native tender bucket configuration mismatch'; END IF;
END $native$;

-- Same signed workspace and role checks as the existing Project Leads tender contract.
-- Match the native CRM attachment pattern; do not grant access to any legacy bucket.
CREATE FUNCTION public.project_leads_tender_storage_allowed_v1(p_path text,p_operation text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $native$
DECLARE parts text[]:=string_to_array(p_path,'/'); w uuid; k uuid; owner_id uuid; object_id uuid; c jsonb;
BEGIN
 IF cardinality(parts) IS DISTINCT FROM 5 OR parts[1]<>'native_pre_bid' OR p_operation IS NULL OR p_operation NOT IN ('upload','read') THEN RETURN false; END IF;
 w:=parts[2]::uuid; k:=parts[3]::uuid; owner_id:=parts[4]::uuid; object_id:=parts[5]::uuid;
 IF p_path IS DISTINCT FROM concat_ws('/','native_pre_bid',w,k,owner_id,object_id) THEN RETURN false; END IF;
 c:=project_leads.tender_document_context(w,k,false,NULL);
 IF p_operation='upload' THEN
  PERFORM project_leads.require_lead_write(w);
  RETURN owner_id=auth.uid();
 END IF;
 IF EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
   WHERE a."ownerType"='pre_bid' AND a."ownerId"=k AND a.kind='OTHER' AND a."archivedAt" IS NULL
    AND f."storageKey"=p_path AND f.status='READY' AND f."archivedAt" IS NULL) THEN RETURN true; END IF;
 IF owner_id IS DISTINCT FROM auth.uid() THEN RETURN false; END IF;
 PERFORM project_leads.require_lead_write(w);
 RETURN true; -- uploader can verify their own immutable pending bytes
EXCEPTION WHEN OTHERS THEN RETURN false;
END $native$;
REVOKE ALL ON FUNCTION public.project_leads_tender_storage_allowed_v1(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_tender_storage_allowed_v1(text,text) TO authenticated;

CREATE POLICY pl_tender_native_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='project-leads-tender-documents' AND public.project_leads_tender_storage_allowed_v1(name,'upload'));
CREATE POLICY pl_tender_native_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-tender-documents' OR
 (owner_id=auth.uid()::text AND public.project_leads_tender_storage_allowed_v1(name,'upload')));
CREATE POLICY pl_tender_native_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='project-leads-tender-documents' AND public.project_leads_tender_storage_allowed_v1(name,'read'));
CREATE POLICY pl_tender_native_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-tender-documents' OR
 (storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info']) AND public.project_leads_tender_storage_allowed_v1(name,'read')));
CREATE POLICY pl_tender_native_no_overwrite ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-tender-documents') WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-tender-documents');
CREATE POLICY pl_tender_native_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-tender-documents');
CREATE POLICY pl_tender_native_no_anon ON storage.objects AS RESTRICTIVE FOR ALL TO anon
 USING(bucket_id IS DISTINCT FROM 'project-leads-tender-documents') WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-tender-documents');

-- Preserve prior scanned versions; native versions honestly retain scannedAt=NULL.
CREATE OR REPLACE FUNCTION project_leads.tender_record(t project_leads.pre_bid_submissions) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',t.id,'leadId',t."leadId",'version',t.version,'deadline',t.deadline,'status',t.status,'bidBondStatus',t."bidBondStatus",'notes',t.notes,'submittedAt',t."submittedAt",'overdue',t.status='PREPARING' AND coalesce(t.deadline<statement_timestamp(),false),
 'documents',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'fileId',f.id,'filename',f."originalName",'mimeType',f."mimeType",'sizeBytes',f."sizeBytes",'checksum',f.checksum,'scannedAt',f."scannedAt",'fileVersion',a."fileVersion",'current',f.id IS NOT DISTINCT FROM t."documentFileId") ORDER BY a."fileVersion" DESC,a.id),'[]'::jsonb)
 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='pre_bid' AND a."ownerId"=t.id AND a.kind='OTHER' AND a."archivedAt" IS NULL AND f."archivedAt" IS NULL AND f.status='READY' AND (f."scannedAt" IS NOT NULL OR starts_with(f."storageKey",'native_pre_bid/'))))
$pl$;

CREATE FUNCTION public.project_leads_native_tender_document_commit_v1(
 p_workspace_id uuid,p_tender_id uuid,p_expected_version integer,p_object_id uuid,
 p_filename text,p_mime_type text,p_size_bytes bigint,p_checksum text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $native$
DECLARE c jsonb:=project_leads.tender_document_context(p_workspace_id,p_tender_id,true,p_expected_version);
 actor uuid:=(c->'actor'->>'id')::uuid; t project_leads.pre_bid_submissions%ROWTYPE;
 file_id uuid:=gen_random_uuid(); attachment_id uuid:=gen_random_uuid(); latest integer;
 path text:=concat_ws('/','native_pre_bid',p_workspace_id,p_tender_id,auth.uid(),p_object_id);
 stamp timestamptz:=clock_timestamp();
BEGIN
 IF p_object_id IS NULL OR p_filename IS NULL OR p_filename<>btrim(p_filename)
 OR length(p_filename) NOT BETWEEN 1 AND 255 OR p_filename~'[[:cntrl:]]'
 OR strpos(p_filename,'/')>0 OR strpos(p_filename,chr(92))>0
 OR p_mime_type IS NULL OR NOT ((p_mime_type='application/pdf' AND p_filename~*'\.pdf$')
 OR (p_mime_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document' AND p_filename~*'\.docx$')
 OR (p_mime_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' AND p_filename~*'\.xlsx$'))
 OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 12 AND 5242880
 OR p_checksum IS NULL OR p_checksum!~'^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Invalid tender document' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM project_leads.leads l JOIN project_leads.pre_bid_submissions b ON b."leadId"=l.id
  WHERE b.id=p_tender_id AND l."archivedAt" IS NULL FOR SHARE OF l;
 IF NOT FOUND THEN RAISE EXCEPTION 'Tender lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT * INTO t FROM project_leads.pre_bid_submissions WHERE id=p_tender_id AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND OR t.version IS DISTINCT FROM p_expected_version THEN RAISE EXCEPTION 'Tender changed' USING ERRCODE='PT409'; END IF;
 -- Storage is authoritative for object existence, owner, size and MIME. The browser
 -- independently reads the immutable object back and records the SHA-256 of its bytes.
 PERFORM 1 FROM storage.objects o WHERE o.bucket_id='project-leads-tender-documents'
  AND o.name=path AND o.owner_id=auth.uid()::text AND o.metadata->>'size'=p_size_bytes::text
  AND lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=p_mime_type FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Stored tender file required' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM project_leads.stored_files f WHERE f."storageKey"=path) THEN
  RAISE EXCEPTION 'Tender document already recorded' USING ERRCODE='PT409';
 END IF;
 SELECT coalesce(max("fileVersion"),0)+1 INTO latest FROM project_leads.attachments
  WHERE "ownerType"='pre_bid' AND "ownerId"=p_tender_id AND kind='OTHER';
 INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,"extractedText",status,"scannedAt","uploadedById","createdById","updatedById","updatedAt")
 VALUES(file_id,path,p_filename,p_mime_type,p_size_bytes,p_checksum,NULL,'READY',NULL,actor,actor,actor,stamp);
 INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","uploadedById","createdById","updatedById","updatedAt")
 VALUES(attachment_id,'pre_bid',p_tender_id,file_id,'OTHER',latest,actor,actor,actor,stamp);
 UPDATE project_leads.pre_bid_submissions SET "documentFileId"=file_id,version=version+1,"updatedAt"=stamp,"updatedById"=actor
  WHERE id=p_tender_id RETURNING * INTO t;
 PERFORM project_leads.client_audit(actor,'tender.document.uploaded','pre_bid',p_tender_id,
  jsonb_build_object('attachmentId',attachment_id,'fileId',file_id,'fileVersion',latest,'checksum',p_checksum,'malwareScanPerformed',false));
 RETURN c||jsonb_build_object('contract','project-leads-tender-document-commit-v1','tenderId',p_tender_id,'tender',project_leads.tender_record(t));
END $native$;

CREATE FUNCTION public.project_leads_native_tender_document_read_v1(p_workspace_id uuid,p_tender_id uuid,p_attachment_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $native$
DECLARE c jsonb:=project_leads.tender_document_context(p_workspace_id,p_tender_id,false,NULL); f record;
BEGIN
 SELECT sf."storageKey",sf."originalName",sf."mimeType",sf."sizeBytes",sf.checksum INTO f
 FROM project_leads.attachments a JOIN project_leads.stored_files sf ON sf.id=a."fileId"
 WHERE a.id=p_attachment_id AND a."ownerType"='pre_bid' AND a."ownerId"=p_tender_id AND a.kind='OTHER'
  AND a."archivedAt" IS NULL AND sf.status='READY' AND sf."archivedAt" IS NULL
  AND starts_with(sf."storageKey",'native_pre_bid/'||p_workspace_id::text||'/'||p_tender_id::text||'/');
 IF NOT FOUND THEN RAISE EXCEPTION 'Native tender document unavailable' USING ERRCODE='PT404'; END IF;
 RETURN c||jsonb_build_object('contract','project-leads-native-tender-document-v1','tenderId',p_tender_id,
  'attachmentId',p_attachment_id,'objectPath',f."storageKey",'filename',f."originalName",'mimeType',f."mimeType",'sizeBytes',f."sizeBytes",'checksum',f.checksum);
END $native$;

REVOKE ALL ON FUNCTION public.project_leads_native_tender_document_commit_v1(uuid,uuid,integer,uuid,text,text,bigint,text),
 public.project_leads_native_tender_document_read_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_native_tender_document_commit_v1(uuid,uuid,integer,uuid,text,text,bigint,text),
 public.project_leads_native_tender_document_read_v1(uuid,uuid,uuid) TO authenticated;
COMMIT;
