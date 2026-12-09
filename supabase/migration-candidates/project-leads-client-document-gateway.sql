-- Qualification only: not a registered production migration or a browser-facing write RPC.
-- The private service must establish the existing verified CRM session before calling these functions.
BEGIN;
CREATE FUNCTION project_leads.client_document_context(w uuid,k uuid,writing boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w);
BEGIN
 IF writing IS NULL OR k IS NULL THEN RAISE EXCEPTION 'Invalid document scope' USING ERRCODE='22023'; END IF;
 IF writing AND c->'actor'->>'role' NOT IN ('admin','sales_estimator','engineer') THEN
  RAISE EXCEPTION 'Document write unavailable' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM project_leads.clients x WHERE x.id=k AND x."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Document library owner unavailable' USING ERRCODE='PT404'; END IF;
 RETURN c;
END $$;

CREATE FUNCTION project_leads.search_client_documents(w uuid,k uuid,q text,n integer,after_version integer,after_created timestamptz,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.client_document_context(w,k,false); items jsonb; cursor_value jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR length(coalesce(q,''))>120
 OR (after_id IS NULL)<>(after_version IS NULL) OR (after_id IS NULL)<>(after_created IS NULL)
 OR after_version<1 THEN RAISE EXCEPTION 'Invalid document page' USING ERRCODE='22023'; END IF;
 WITH page AS (
  SELECT a.id,a."fileVersion",a."createdAt",jsonb_build_object(
   'id',a.id,'fileId',f.id,'filename',f."originalName",'category',a.kind,'mimeType',f."mimeType",
   'sizeBytes',f."sizeBytes",'checksum',f.checksum,'scannedAt',f."scannedAt",
   'fileVersion',a."fileVersion",'createdAt',a."createdAt",'contentIndexed',f."extractedText" IS NOT NULL) item
  FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
  WHERE a."ownerType"='library_client' AND a."ownerId"=k AND a."archivedAt" IS NULL
   AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL
   AND (after_id IS NULL OR (a."fileVersion",a."createdAt",a.id)<(after_version,after_created,after_id))
   AND strpos(lower(normalize(concat_ws(' ',f."originalName",a.kind::text,f."extractedText"))),lower(normalize(btrim(coalesce(q,'')))))>0
  ORDER BY a."fileVersion" DESC,a."createdAt" DESC,a.id DESC LIMIT n+1
 ), bounded AS (SELECT * FROM page ORDER BY "fileVersion" DESC,"createdAt" DESC,id DESC LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(item ORDER BY "fileVersion" DESC,"createdAt" DESC,id DESC) FROM bounded),'[]'::jsonb),
  CASE WHEN (SELECT count(*) FROM page)>n THEN (SELECT jsonb_build_object('id',id,'fileVersion',"fileVersion",'createdAt',"createdAt") FROM bounded ORDER BY "fileVersion","createdAt",id LIMIT 1) ELSE NULL END
 INTO items,cursor_value;
 -- Empty query matches everything (strpos(text,'')=1).
 RETURN c||jsonb_build_object('contract','project-leads-client-documents-v1','clientId',k,'items',items,'nextCursor',cursor_value);
END $$;

-- Only the trusted private processor may call this after a real clean scan and storage PUT.
-- No public/anonymous/authenticated/service_role grant, no client-supplied actor or scan flag.
CREATE FUNCTION project_leads.commit_client_document(w uuid,k uuid,category text,expected integer,filename text,mime text,bytes bigint,checksum_value text,storage_key text,extracted text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.client_document_context(w,k,true); actor uuid:=(c->'actor'->>'id')::uuid;
 file_id uuid:=gen_random_uuid(); attachment_id uuid:=gen_random_uuid(); latest integer; stamp timestamptz:=clock_timestamp();
BEGIN
 IF category IS NULL OR category NOT IN ('DATASHEET','DRAWING','QUOTATION','PHOTO','CORRESPONDENCE','OTHER')
 OR expected IS NULL OR expected<0 OR expected>=2147483647 OR filename IS NULL OR filename<>btrim(filename)
 OR length(filename) NOT BETWEEN 1 AND 255 OR filename~'[[:cntrl:]]' OR strpos(filename,'/')>0 OR strpos(filename,chr(92))>0
 OR mime IS NULL OR NOT ((mime='application/pdf' AND filename~*'\.pdf$') OR
 (mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document' AND filename~*'\.docx$') OR
 (mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' AND filename~*'\.xlsx$') OR
 (mime='image/png' AND filename~*'\.png$') OR (mime='image/jpeg' AND filename~*'\.jpe?g$'))
 OR bytes IS NULL OR bytes NOT BETWEEN 8 AND 5242880 OR checksum_value IS NULL OR checksum_value!~'^[0-9a-f]{64}$'
 OR storage_key IS NULL OR storage_key!~('^library_client/'||k::text||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
 OR length(extracted)>200000 THEN RAISE EXCEPTION 'Invalid processed document' USING ERRCODE='22023'; END IF;
 -- Hold the active owner while committing, then serialize exactly the original document series.
 PERFORM 1 FROM project_leads.clients x WHERE x.id=k AND x."archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document library owner unavailable' USING ERRCODE='PT404'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext('library_client:'||k::text||':'||category||':'||filename)::bigint);
 SELECT coalesce(max(a."fileVersion"),0) INTO latest FROM project_leads.attachments a
 JOIN project_leads.stored_files f ON f.id=a."fileId" WHERE a."ownerType"='library_client' AND a."ownerId"=k
 AND a.kind::text=category AND f."originalName"=filename AND a."archivedAt" IS NULL
 AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL;
 IF latest<>expected THEN RAISE EXCEPTION 'Document version changed' USING ERRCODE='PT409'; END IF;
 INSERT INTO project_leads.stored_files(id,"storageKey","originalName","mimeType","sizeBytes",checksum,"extractedText",status,"scannedAt","uploadedById","createdById","updatedById","updatedAt")
 VALUES(file_id,storage_key,filename,mime,bytes,checksum_value,extracted,'READY',stamp,actor,actor,actor,stamp);
 INSERT INTO project_leads.attachments(id,"ownerType","ownerId","fileId",kind,"fileVersion","uploadedById","createdById","updatedById","updatedAt")
 VALUES(attachment_id,'library_client',k,file_id,category::project_leads.attachment_kind,expected+1,actor,actor,actor,stamp);
 PERFORM project_leads.client_audit(actor,'collaboration.document.uploaded','attachment',attachment_id,
  jsonb_build_object('ownerType','library_client','ownerId',k,'fileVersion',expected+1,'checksum',checksum_value));
 RETURN c||jsonb_build_object('contract','project-leads-client-document-commit-v1','clientId',k,
  'document',jsonb_build_object('id',attachment_id,'fileId',file_id,'filename',filename,'category',category,
  'mimeType',mime,'sizeBytes',bytes,'checksum',checksum_value,'scannedAt',stamp,'fileVersion',expected+1,'createdAt',stamp,'contentIndexed',extracted IS NOT NULL));
END $$;

CREATE FUNCTION project_leads.client_document_object(w uuid,k uuid,attachment_id uuid,preview boolean) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.client_document_context(w,k,false); f record;
BEGIN
 IF preview IS NULL OR attachment_id IS NULL THEN RAISE EXCEPTION 'Invalid document retrieval' USING ERRCODE='22023'; END IF;
 SELECT x."storageKey",x."originalName",x."mimeType",x.checksum INTO f
 FROM project_leads.attachments a JOIN project_leads.stored_files x ON x.id=a."fileId"
 WHERE a.id=attachment_id AND a."ownerType"='library_client' AND a."ownerId"=k AND a."archivedAt" IS NULL
 AND x."archivedAt" IS NULL AND x.status='READY' AND x."scannedAt" IS NOT NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Document unavailable for this entity' USING ERRCODE='PT404'; END IF;
 IF preview AND f."mimeType" NOT IN ('application/pdf','image/png','image/jpeg') THEN
  RAISE EXCEPTION 'Preview is available for PDF and images' USING ERRCODE='22023'; END IF;
 -- Internal response only; the gateway returns a short-lived signed URL, not the raw key.
 RETURN c||jsonb_build_object('contract','project-leads-client-document-object-v1','clientId',k,
 'attachmentId',attachment_id,'storageKey',f."storageKey",'filename',f."originalName",'mimeType',f."mimeType",'checksum',f.checksum);
END $$;
REVOKE ALL ON FUNCTION project_leads.client_document_context(uuid,uuid,boolean),
 project_leads.search_client_documents(uuid,uuid,text,integer,integer,timestamptz,uuid),
 project_leads.commit_client_document(uuid,uuid,text,integer,text,text,bigint,text,text,text),
 project_leads.client_document_object(uuid,uuid,uuid,boolean)
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
