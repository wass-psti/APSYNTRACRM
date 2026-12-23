-- Inactive candidate; native lead documents only, no production mutation.
BEGIN;
CREATE FUNCTION project_leads.native_lead_document_context(w uuid,k uuid,writing boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF writing IS NULL OR k IS NULL THEN RAISE EXCEPTION 'Invalid document scope' USING ERRCODE='22023'; END IF;
 IF writing AND c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Document write unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM project_leads.leads x WHERE x.id=k AND x."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Document library owner unavailable' USING ERRCODE='PT404'; END IF;
 RETURN c;
END $$;

REVOKE ALL ON FUNCTION project_leads.native_lead_document_context(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('project-leads-lead-documents','project-leads-lead-documents',false,5242880,
 ARRAY['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/png','image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- Do not silently reuse a public or differently configured bucket.
DO $native$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='project-leads-lead-documents' AND public IS FALSE
   AND file_size_limit=5242880 AND allowed_mime_types @> ARRAY['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','image/png','image/jpeg']::text[]
   AND cardinality(allowed_mime_types)=5) THEN RAISE EXCEPTION 'Native lead bucket configuration mismatch'; END IF;
END $native$;

-- Same signed workspace and role checks as the existing Project Leads tender contract.
-- Match the native CRM attachment pattern; do not grant access to any legacy bucket.
CREATE FUNCTION public.project_leads_lead_storage_allowed_v1(p_path text,p_operation text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $native$
DECLARE parts text[]:=string_to_array(p_path,'/'); w uuid; k uuid; owner_id uuid; object_id uuid; c jsonb;
BEGIN
 IF cardinality(parts) IS DISTINCT FROM 5 OR parts[1]<>'native_library_lead' OR p_operation IS NULL OR p_operation NOT IN ('upload','read') THEN RETURN false; END IF;
 w:=parts[2]::uuid; k:=parts[3]::uuid; owner_id:=parts[4]::uuid; object_id:=parts[5]::uuid;
 IF p_path IS DISTINCT FROM concat_ws('/','native_library_lead',w,k,owner_id,object_id) THEN RETURN false; END IF;
 c:=project_leads.native_lead_document_context(w,k,false);
 IF p_operation='upload' THEN
  PERFORM project_leads.native_lead_document_context(w,k,true);
  RETURN owner_id=auth.uid();
 END IF;
 IF EXISTS(SELECT 1 FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
   WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL
    AND f."storageKey"=p_path AND f.status='READY' AND f."archivedAt" IS NULL) THEN RETURN true; END IF;
 IF owner_id IS DISTINCT FROM auth.uid() THEN RETURN false; END IF;
 PERFORM project_leads.native_lead_document_context(w,k,true);
 RETURN true; -- uploader can verify their own immutable pending bytes
EXCEPTION WHEN OTHERS THEN RETURN false;
END $native$;
REVOKE ALL ON FUNCTION public.project_leads_lead_storage_allowed_v1(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_lead_storage_allowed_v1(text,text) TO authenticated;

CREATE POLICY pl_lead_native_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='project-leads-lead-documents' AND public.project_leads_lead_storage_allowed_v1(name,'upload'));
CREATE POLICY pl_lead_native_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated
 WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-lead-documents' OR
 (owner_id=auth.uid()::text AND public.project_leads_lead_storage_allowed_v1(name,'upload')));
CREATE POLICY pl_lead_native_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='project-leads-lead-documents' AND public.project_leads_lead_storage_allowed_v1(name,'read'));
CREATE POLICY pl_lead_native_read_guard ON storage.objects AS RESTRICTIVE FOR SELECT TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-lead-documents' OR
 (storage.allow_any_operation(ARRAY['object.get_authenticated','object.get_authenticated_info']) AND public.project_leads_lead_storage_allowed_v1(name,'read')));
CREATE POLICY pl_lead_native_no_overwrite ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-lead-documents') WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-lead-documents');
CREATE POLICY pl_lead_native_no_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated
 USING(bucket_id IS DISTINCT FROM 'project-leads-lead-documents');
CREATE POLICY pl_lead_native_no_anon ON storage.objects AS RESTRICTIVE FOR ALL TO anon
 USING(bucket_id IS DISTINCT FROM 'project-leads-lead-documents') WITH CHECK(bucket_id IS DISTINCT FROM 'project-leads-lead-documents');

CREATE FUNCTION public.project_leads_native_lead_documents_v1(p_workspace_id uuid,p_lead_id uuid,p_query text,p_limit integer,p_after_version integer,p_after_created timestamptz,p_after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w uuid:=p_workspace_id; k uuid:=p_lead_id; q text:=p_query; n integer:=p_limit; after_version integer:=p_after_version; after_created timestamptz:=p_after_created; after_id uuid:=p_after_id; c jsonb:=project_leads.native_lead_document_context(w,k,false); items jsonb; cursor_value jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR length(coalesce(q,''))>120
 OR (after_id IS NULL)<>(after_version IS NULL) OR (after_id IS NULL)<>(after_created IS NULL)
 OR after_version<1 THEN RAISE EXCEPTION 'Invalid document page' USING ERRCODE='22023'; END IF;
 WITH page AS (
  SELECT a.id,a."fileVersion",a."createdAt",jsonb_build_object(
   'id',a.id,'fileId',f.id,'filename',f."originalName",'category',a.kind,'mimeType',f."mimeType",
   'sizeBytes',f."sizeBytes",'checksum',f.checksum,'scannedAt',f."scannedAt",
   'fileVersion',a."fileVersion",'createdAt',a."createdAt",'contentIndexed',f."extractedText" IS NOT NULL,'nativeAvailable',starts_with(f."storageKey",'native_library_lead/'||w::text||'/'||k::text||'/'),'current',NOT EXISTS(SELECT 1 FROM project_leads.attachments a2 JOIN project_leads.stored_files f2 ON f2.id=a2."fileId" WHERE a2."ownerType"='library_lead' AND a2."ownerId"=k AND a2.kind=a.kind AND f2."originalName"=f."originalName" AND a2."archivedAt" IS NULL AND f2."archivedAt" IS NULL AND f2.status='READY' AND a2."fileVersion">a."fileVersion")) item
  FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
  WHERE a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL
   AND f."archivedAt" IS NULL AND f.status='READY' AND (f."scannedAt" IS NOT NULL OR starts_with(f."storageKey",'native_library_lead/'||w::text||'/'||k::text||'/'))
   AND (after_id IS NULL OR (a."fileVersion",a."createdAt",a.id)<(after_version,after_created,after_id))
   AND strpos(lower(normalize(concat_ws(' ',f."originalName",a.kind::text,f."extractedText"))),lower(normalize(btrim(coalesce(q,'')))))>0
  ORDER BY a."fileVersion" DESC,a."createdAt" DESC,a.id DESC LIMIT n+1
 ), bounded AS (SELECT * FROM page ORDER BY "fileVersion" DESC,"createdAt" DESC,id DESC LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(item ORDER BY "fileVersion" DESC,"createdAt" DESC,id DESC) FROM bounded),'[]'::jsonb),
  CASE WHEN (SELECT count(*) FROM page)>n THEN (SELECT jsonb_build_object('id',id,'fileVersion',"fileVersion",'createdAt',"createdAt") FROM bounded ORDER BY "fileVersion","createdAt",id LIMIT 1) ELSE NULL END
 INTO items,cursor_value;
 -- Empty query matches everything (strpos(text,'')=1).
 RETURN c||jsonb_build_object('contract','project-leads-native-lead-documents-v1','leadId',k,'items',items,'nextCursor',cursor_value);
END $$;

CREATE FUNCTION public.project_leads_native_lead_document_commit_v1(p_workspace_id uuid,p_lead_id uuid,p_category text,p_expected_version integer,p_filename text,p_mime_type text,p_size_bytes bigint,p_checksum text,p_object_id uuid) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE w uuid:=p_workspace_id; k uuid:=p_lead_id; category text:=p_category; expected integer:=p_expected_version; filename text:=p_filename; mime text:=p_mime_type; bytes bigint:=p_size_bytes; checksum_value text:=p_checksum; storage_key text:=concat_ws('/','native_library_lead',w,k,auth.uid(),p_object_id); c jsonb:=project_leads.native_lead_document_context(w,k,true); actor uuid:=(c->'actor'->>'id')::uuid;
 file_id uuid:=gen_random_uuid(); attachment_id uuid:=gen_random_uuid(); latest integer; stamp timestamptz:=clock_timestamp();
BEGIN
 IF category IS NULL OR category NOT IN ('DATASHEET','DRAWING','QUOTATION','PHOTO','CORRESPONDENCE','OTHER')
 OR expected IS NULL OR expected<0 OR expected>=2147483647 OR filename IS NULL OR filename<>btrim(filename)
 OR length(filename) NOT BETWEEN 1 AND 255 OR filename~'[[:cntrl:]]' OR strpos(filename,'/')>0 OR strpos(filename,chr(92))>0
 OR mime IS NULL OR NOT ((mime='application/pdf' AND filename~*'\.pdf$') OR
 (mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document' AND filename~*'\.docx$') OR
 (mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' AND filename~*'\.xlsx$') OR
 (mime='image/png' AND filename~*'\.png$') OR (mime='image/jpeg' AND filename~*'\.jpe?g$'))
 OR bytes IS NULL OR bytes NOT BETWEEN 12 AND 5242880 OR checksum_value IS NULL OR checksum_value!~'^[0-9a-f]{64}$'
 OR p_object_id IS NULL THEN RAISE EXCEPTION 'Invalid processed document' USING ERRCODE='22023'; END IF;
 -- Hold the active owner while committing, then serialize exactly the original document series.
 PERFORM 1 FROM project_leads.leads x WHERE x.id=k AND x."archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document library owner unavailable' USING ERRCODE='PT404'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('library_lead:'||k::text||':'||category||':'||filename)::bigint);
 SELECT coalesce(max(a."fileVersion"),0) INTO latest FROM project_leads.attachments a
 JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_lead' AND a."ownerId"=k
 AND a.kind::text=category AND f."originalName"=filename AND a."archivedAt" IS NULL
 AND f."archivedAt" IS NULL AND f.status='READY' ;
 IF latest<>expected THEN RAISE EXCEPTION 'Document version changed' USING ERRCODE='PT409'; END IF;
 PERFORM 1 FROM storage.objects o WHERE o.bucket_id='project-leads-lead-documents' AND o.name=storage_key AND o.owner_id=auth.uid()::text AND o.metadata->>'size'=bytes::text AND lower(split_part(coalesce(o.metadata->>'mimetype',''),';',1))=mime FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Stored lead file required' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM project_leads.stored_files f WHERE f."storageKey"=storage_key) THEN RAISE EXCEPTION 'Document already recorded' USING ERRCODE='PT409'; END IF;
 INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,"extractedText",status,"scannedAt","uploadedById","createdById","updatedById","updatedAt")
 VALUES(file_id,storage_key,filename,mime,bytes,checksum_value,NULL,'READY',NULL,actor,actor,actor,stamp);
 INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","uploadedById","createdById","updatedById","updatedAt")
 VALUES(attachment_id,'library_lead',k,file_id,category::project_leads.attachment_kind,expected+1,actor,actor,actor,stamp);
 PERFORM project_leads.client_audit(actor,'collaboration.document.uploaded','attachment',attachment_id,
  jsonb_build_object('ownerType','library_lead','ownerId',k,'fileVersion',expected+1,'checksum',checksum_value,'malwareScanPerformed',false));
 RETURN c||jsonb_build_object('contract','project-leads-native-lead-document-commit-v1','leadId',k,
  'document',jsonb_build_object('id',attachment_id,'fileId',file_id,'filename',filename,'category',category,
  'mimeType',mime,'sizeBytes',bytes,'checksum',checksum_value,'scannedAt',NULL,'fileVersion',expected+1,'createdAt',stamp,'contentIndexed',false,'nativeAvailable',true,'current',true));
END $$;

CREATE FUNCTION public.project_leads_native_lead_document_read_v1(p_workspace_id uuid,p_lead_id uuid,p_attachment_id uuid,p_preview boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w uuid:=p_workspace_id; k uuid:=p_lead_id; attachment_id uuid:=p_attachment_id; preview boolean:=p_preview; c jsonb:=project_leads.native_lead_document_context(w,k,false); f record;
BEGIN
 IF preview IS NULL OR attachment_id IS NULL THEN RAISE EXCEPTION 'Invalid document retrieval' USING ERRCODE='22023'; END IF;
 SELECT x."storageKey",x."originalName",x."mimeType",x."sizeBytes",x.checksum INTO f
 FROM project_leads.attachments a JOIN project_leads.stored_files x ON x.id=a."fileId"
 WHERE a.id=attachment_id AND a."ownerType"='library_lead' AND a."ownerId"=k AND a."archivedAt" IS NULL
 AND x."archivedAt" IS NULL AND x.status='READY' AND starts_with(x."storageKey",'native_library_lead/'||w::text||'/'||k::text||'/');
 IF NOT FOUND THEN RAISE EXCEPTION 'Document unavailable for this entity' USING ERRCODE='PT404'; END IF;
 IF preview AND f."mimeType" NOT IN ('application/pdf','image/png','image/jpeg') THEN
  RAISE EXCEPTION 'Preview is available for PDF and images' USING ERRCODE='22023'; END IF;
 -- The browser retrieves this exact private object with its existing signed session.
 RETURN c||jsonb_build_object('contract','project-leads-native-lead-document-v1','leadId',k,
 'attachmentId',attachment_id,'objectPath',f."storageKey",'sizeBytes',f."sizeBytes",'filename',f."originalName",'mimeType',f."mimeType",'checksum',f.checksum);
END $$;
REVOKE ALL ON FUNCTION public.project_leads_native_lead_documents_v1(uuid,uuid,text,integer,integer,timestamptz,uuid),
 public.project_leads_native_lead_document_commit_v1(uuid,uuid,text,integer,text,text,bigint,text,uuid),
 public.project_leads_native_lead_document_read_v1(uuid,uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.project_leads_native_lead_documents_v1(uuid,uuid,text,integer,integer,timestamptz,uuid),
 public.project_leads_native_lead_document_commit_v1(uuid,uuid,text,integer,text,text,bigint,text,uuid),
 public.project_leads_native_lead_document_read_v1(uuid,uuid,uuid,boolean) TO authenticated;
COMMIT;
