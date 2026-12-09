-- CP-PL-PDE-01H-UAT.2C.3: qualification-only additive read projection.
-- No production activation, new grants, storage mutations, or historical migration edits.
BEGIN;
CREATE OR REPLACE FUNCTION project_leads.read_client_detail(w uuid,k uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); master jsonb; metrics jsonb; section_counts jsonb;
BEGIN
 SELECT jsonb_build_object('id',cl.id,'name',cl.name,'industry',cl.industry,'address',cl.address,'notes',cl.notes,
 'preferredCurrencyCode',cl."preferredCurrencyCode",'preferredCurrencyName',(SELECT cu.name FROM project_leads.currencies cu WHERE cu.code=cl."preferredCurrencyCode"),'preferredLanguage',cl."preferredLanguage",'version',cl.version)
 INTO master FROM project_leads.clients cl WHERE cl.id=k AND cl."archivedAt" IS NULL;
 IF master IS NULL THEN RAISE EXCEPTION 'Client unavailable' USING ERRCODE='22023'; END IF;
 WITH leads AS (
  SELECT l.id,l."updatedAt" FROM project_leads.leads l WHERE l."clientId"=k AND l."archivedAt" IS NULL
 ), latest_quotes AS (
  SELECT DISTINCT ON (q."quoteNo") q."quoteNo",q.status,q."currencyCode",q."grandTotal"
  FROM project_leads.quotes q JOIN leads l ON l.id=q."leadId"
  WHERE q."archivedAt" IS NULL AND q.status NOT IN ('DRAFT','PENDING_APPROVAL')
  ORDER BY q."quoteNo",q.revision DESC,q.id DESC
 ), relevant AS (
  SELECT * FROM latest_quotes WHERE status IN ('SENT','ACCEPTED')
 ), totals AS (
  SELECT "currencyCode",count(*) quoted_count,count(*) FILTER(WHERE status='ACCEPTED') won_count,
   sum("grandTotal") quoted,coalesce(sum("grandTotal") FILTER(WHERE status='ACCEPTED'),0::numeric(18,4)) won
  FROM relevant GROUP BY "currencyCode"
 ), amounts AS (
  SELECT *,CASE WHEN quoted=0 THEN 0 ELSE round(100*won/quoted,2) END rate FROM totals
 ), interactions AS (
  SELECT "updatedAt" AS at FROM leads
  UNION ALL SELECT p."createdAt" FROM project_leads.posts p JOIN leads l ON l.id=p."leadId" WHERE p."archivedAt" IS NULL
  UNION ALL SELECT q."updatedAt" FROM project_leads.quotes q JOIN leads l ON l.id=q."leadId" WHERE q."archivedAt" IS NULL
  UNION ALL SELECT p."updatedAt" FROM project_leads.purchase_orders p JOIN leads l ON l.id=p."leadId" WHERE p."archivedAt" IS NULL
 )
 SELECT jsonb_build_object('leadCount',(SELECT count(*) FROM leads),
 'quoteCount',coalesce(sum(quoted_count),0),'acceptedQuoteCount',coalesce(sum(won_count),0),
 'quoteWinRateCount',CASE WHEN coalesce(sum(quoted_count),0)=0 THEN 0 ELSE round(100*sum(won_count)/sum(quoted_count),2) END,
 'lastInteractionAt',(SELECT max(at) FROM interactions))
 || jsonb_build_object(
 'quotedValue',CASE WHEN count(*)>1 THEN NULL WHEN count(*)=0 THEN '0.0000' ELSE max(quoted)::text END,
 'wonValue',CASE WHEN count(*)>1 THEN NULL WHEN count(*)=0 THEN '0.0000' ELSE max(won)::text END,
 'quoteWinRateValue',CASE WHEN count(*)>1 THEN NULL ELSE coalesce(max(rate),0) END,
 'quoteValuesByCurrency',coalesce(jsonb_agg(jsonb_build_object('currencyCode',"currencyCode",'quoteCount',quoted_count,
 'acceptedQuoteCount',won_count,'quotedValue',quoted::text,'wonValue',won::text,'quoteWinRateValue',rate) ORDER BY "currencyCode"),'[]'::jsonb))
 INTO metrics FROM amounts;
 -- Counts describe all active related records, not only the bounded page or selling KPI.
 SELECT jsonb_build_object(
 'contacts',(SELECT count(*) FROM project_leads.contacts x WHERE x."clientId"=k AND x."archivedAt" IS NULL),
 'sites',(SELECT count(*) FROM project_leads.sites x WHERE x."clientId"=k AND x."archivedAt" IS NULL),
 'leads',(SELECT count(*) FROM project_leads.leads x WHERE x."clientId"=k AND x."archivedAt" IS NULL),
 'quotes',(SELECT count(*) FROM project_leads.quotes x JOIN project_leads.leads l ON l.id=x."leadId" WHERE l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL),
 'purchase-orders',(SELECT count(*) FROM project_leads.purchase_orders x JOIN project_leads.leads l ON l.id=x."leadId" WHERE l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL))
 INTO section_counts;
 RETURN c||jsonb_build_object('contract','project-leads-client-detail-v1','client',master,'metrics',metrics,'sectionCounts',section_counts,'documentLibraryMetadata',true);
END $$;

CREATE OR REPLACE FUNCTION project_leads.read_client_records(w uuid,k uuid,kind text,n integer,after_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb:=project_leads.signed_context(w); data jsonb; next_cursor jsonb;
BEGIN
 IF n IS NULL OR n NOT BETWEEN 1 AND 100 OR kind IS NULL OR kind NOT IN ('contacts','sites','leads','quotes','purchase-orders','documents')
 OR NOT EXISTS(SELECT 1 FROM project_leads.clients cl WHERE cl.id=k AND cl."archivedAt" IS NULL) THEN
  RAISE EXCEPTION 'Invalid client records request' USING ERRCODE='22023'; END IF;
 WITH related AS (
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'roleTitle',x."roleTitle",'email',x.email,'phone',x.phone,
   'preferredLanguage',x."preferredLanguage",'isPrimary',x."isPrimary",'version',x.version) item
  FROM project_leads.contacts x WHERE kind='contacts' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'address',x.address,'latitude',x.latitude,'longitude',x.longitude,'version',x.version)
  FROM project_leads.sites x WHERE kind='sites' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x.name,'leadNo',x."leadNo",'stage',st.label,'type',ty.label,'updatedAt',x."updatedAt",
   'assigneeCount',(SELECT count(*) FROM project_leads.lead_assignees a WHERE a."leadId"=x.id AND a."archivedAt" IS NULL),
   'assignees',(SELECT coalesce(jsonb_agg(jsonb_build_object('userId',a.id,'name',a.name,'roleOnLead',a."roleOnLead") ORDER BY a.name,a.id),'[]'::jsonb)
      FROM (SELECT u.id,u.name,la."roleOnLead" FROM project_leads.lead_assignees la JOIN project_leads.users u ON u.id=la."userId"
       WHERE la."leadId"=x.id AND la."archivedAt" IS NULL ORDER BY u.name,u.id LIMIT 100) a))
  FROM project_leads.leads x JOIN project_leads.stage_definitions st ON st.id=x."stageId" LEFT JOIN project_leads.lead_type_definitions ty ON ty.id=x."typeId"
  WHERE kind='leads' AND x."clientId"=k AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x."quoteNo",'leadName',l.name,'revision',x.revision,'status',x.status,'currencyCode',x."currencyCode")
  ||jsonb_build_object('grandTotal',x."grandTotal"::text)
  FROM project_leads.quotes x JOIN project_leads.leads l ON l.id=x."leadId"
  WHERE kind='quotes' AND l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT x.id,jsonb_build_object('id',x.id,'name',x."poNo",'leadName',l.name,'poDate',x."poDate",'currencyCode',x."currencyCode")
  ||jsonb_build_object('amount',x.amount::text)
  FROM project_leads.purchase_orders x JOIN project_leads.leads l ON l.id=x."leadId"
  WHERE kind='purchase-orders' AND l."clientId"=k AND l."archivedAt" IS NULL AND x."archivedAt" IS NULL AND (after_id IS NULL OR x.id>after_id)
  UNION ALL
  SELECT a.id,jsonb_build_object('id',a.id,'name',f."originalName",'category',a.kind,'fileVersion',a."fileVersion",
   'mimeType',f."mimeType",'sizeBytes',f."sizeBytes",'checksum',f.checksum,'scannedAt',f."scannedAt",'createdAt',a."createdAt",'contentIndexed',f."extractedText" IS NOT NULL)
  FROM project_leads.attachments a JOIN project_leads.stored_files f ON f.id=a."fileId"
  WHERE $3='documents' AND a."ownerType"='library_client' AND a."ownerId"=k AND a."archivedAt" IS NULL
   AND f."archivedAt" IS NULL AND f.status='READY' AND f."scannedAt" IS NOT NULL AND (after_id IS NULL OR a.id>after_id)
 ), page AS (SELECT * FROM related ORDER BY id LIMIT n+1),
 bounded AS (SELECT * FROM page ORDER BY id LIMIT n)
 SELECT coalesce((SELECT jsonb_agg(item ORDER BY id) FROM bounded),'[]'::jsonb),
 CASE WHEN (SELECT count(*) FROM page)>n THEN (SELECT jsonb_build_object('id',id) FROM bounded ORDER BY id DESC LIMIT 1) ELSE NULL END
 INTO data,next_cursor;
 RETURN c||jsonb_build_object('contract','project-leads-client-records-v1','clientId',k,'kind',kind,'items',data,'nextCursor',next_cursor);
END $$;
COMMIT;
