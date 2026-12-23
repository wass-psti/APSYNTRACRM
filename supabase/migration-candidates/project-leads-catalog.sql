-- CP-PL-PDE-COMPLETION-01: inactive candidate; reuse existing catalog tables.
BEGIN;
CREATE FUNCTION project_leads.catalog_text(f jsonb,k text,n integer,required boolean DEFAULT false) RETURNS text
LANGUAGE plpgsql IMMUTABLE SET search_path='' AS $pl$
DECLARE v text;
BEGIN
 IF f ? k AND jsonb_typeof(f->k) NOT IN ('string','null') THEN RAISE EXCEPTION 'Invalid %',k USING ERRCODE='22023'; END IF;
 v:=nullif(btrim(f->>k),'');
 IF (required AND v IS NULL) OR length(v)>n THEN RAISE EXCEPTION 'Invalid %',k USING ERRCODE='22023'; END IF;
 RETURN v;
END $pl$;

CREATE FUNCTION project_leads.catalog_product_fields(f jsonb,old project_leads.products) RETURNS project_leads.products
LANGUAGE plpgsql STABLE SET search_path='' AS $pl$
DECLARE p project_leads.products:=old; unit_text text;
BEGIN
 p."partNo":=project_leads.catalog_text(f,'partNo',100,true);
 p.description:=project_leads.catalog_text(f,'description',10000,true);
 p.brand:=project_leads.catalog_text(f,'brand',120);
 IF strpos(p."partNo",chr(31))>0 OR strpos(coalesce(p.brand,''),chr(31))>0 THEN RAISE EXCEPTION 'Invalid product identity' USING ERRCODE='22023';END IF;
 p."identityKey":=lower(coalesce(p.brand,''))||chr(31)||lower(p."partNo");
 unit_text:=lower(project_leads.catalog_text(f,'unit',80,true));
 SELECT u.id INTO p."unitId" FROM project_leads.units u WHERE u."isActive" AND u."archivedAt" IS NULL AND
 (lower(u.code)=unit_text OR lower(u.label)=unit_text OR EXISTS(SELECT 1 FROM project_leads.unit_aliases a WHERE a."unitId"=u.id AND a."normalizedAlias"=unit_text AND a."archivedAt" IS NULL))
 ORDER BY CASE WHEN lower(u.code)=unit_text THEN 0 WHEN lower(u.label)=unit_text THEN 1 ELSE 2 END,u.id LIMIT 1;
 IF p."unitId" IS NULL THEN RAISE EXCEPTION 'Unknown unit' USING ERRCODE='22023';END IF;
 p."categoryId":=nullif(f->>'categoryId','')::uuid;
 p."defaultSupplierId":=nullif(f->>'defaultSupplierId','')::uuid;
 IF p."categoryId" IS NOT NULL AND p."categoryId" IS DISTINCT FROM old."categoryId" AND NOT EXISTS(SELECT 1 FROM project_leads.product_categories WHERE id=p."categoryId" AND "isActive" AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Category unavailable' USING ERRCODE='22023';END IF;
 IF p."defaultSupplierId" IS NOT NULL AND p."defaultSupplierId" IS DISTINCT FROM old."defaultSupplierId" AND NOT EXISTS(SELECT 1 FROM project_leads.suppliers WHERE id=p."defaultSupplierId" AND status='active' AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Supplier unavailable' USING ERRCODE='22023';END IF;
 IF f ? 'listBuyingPrice' THEN p."listBuyingPrice":=CASE WHEN project_leads.catalog_text(f,'listBuyingPrice',40) IS NULL THEN NULL ELSE project_leads.boq_input_decimal(f->>'listBuyingPrice',true) END;END IF;
 IF f ? 'currencyCode' THEN p."currencyCode":=upper(project_leads.catalog_text(f,'currencyCode',3));END IF;
 IF (p."listBuyingPrice" IS NOT NULL AND p."currencyCode" IS NULL) OR (p."currencyCode" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=p."currencyCode" AND "isActive" AND "archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Select an active buying currency' USING ERRCODE='22023';END IF;
 RETURN p;
END $pl$;

CREATE FUNCTION project_leads.catalog_product_projection(p project_leads.products,commercial boolean) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',p.id,'partNo',p."partNo",'description',p.description,'brand',p.brand,'categoryId',p."categoryId",'category',(SELECT jsonb_build_object('id',c.id,'label',c.label) FROM project_leads.product_categories c WHERE c.id=p."categoryId"),
 'unit',(SELECT jsonb_build_object('code',u.code,'label',u.label) FROM project_leads.units u WHERE u.id=p."unitId"),
 'defaultSupplierId',p."defaultSupplierId",'defaultSupplier',(SELECT jsonb_build_object('id',s.id,'name',s.name,'status',s.status) FROM project_leads.suppliers s WHERE s.id=p."defaultSupplierId"),
 'version',p.version,'isActive',p."isActive",'archivedAt',p."archivedAt",'datasheetFileId',p."datasheetFileId",'datasheetName',(SELECT f."originalName" FROM project_leads.stored_files f WHERE f.id=p."datasheetFileId" AND f.status='READY' AND f."scannedAt" IS NOT NULL AND f."archivedAt" IS NULL))
 ||CASE WHEN commercial THEN jsonb_build_object('listBuyingPrice',trim_scale(p."listBuyingPrice")::text,'currencyCode',p."currencyCode") ELSE '{}'::jsonb END
$pl$;

CREATE FUNCTION project_leads.catalog_read(w uuid,kind text,k uuid,product uuid,q text,n integer,o integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=(c->'actor'->>'commercial')::boolean; items jsonb; total integer; result jsonb; mapping_id uuid;
BEGIN
 IF kind IS NULL OR kind NOT IN ('products','suppliers','supplierProducts','priceHistory') OR n IS NULL OR n NOT BETWEEN 1 AND 100 OR o IS NULL OR o<0 OR q IS NULL OR length(q)>120 THEN RAISE EXCEPTION 'Invalid catalog query' USING ERRCODE='22023';END IF;
 IF kind<>'products' AND NOT commercial THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF kind='products' THEN
  SELECT count(*) INTO total FROM project_leads.products p WHERE p."isActive" AND p."archivedAt" IS NULL AND (k IS NULL OR p."categoryId"=k) AND (product IS NULL OR p."defaultSupplierId"=product) AND (q='' OR strpos(lower(concat_ws(' ',p."partNo",p.brand,p.description)),lower(q))>0);
  SELECT coalesce(jsonb_agg(project_leads.catalog_product_projection(p,commercial) ORDER BY p.brand NULLS LAST,p."partNo",p.id),'[]') INTO items FROM (SELECT p.id FROM project_leads.products p WHERE p."isActive" AND p."archivedAt" IS NULL AND (k IS NULL OR p."categoryId"=k) AND (product IS NULL OR p."defaultSupplierId"=product) AND (q='' OR strpos(lower(concat_ws(' ',p."partNo",p.brand,p.description)),lower(q))>0) ORDER BY p.brand NULLS LAST,p."partNo",p.id LIMIT n OFFSET o) page JOIN project_leads.products p ON p.id=page.id;
 ELSIF kind='suppliers' THEN
  SELECT count(*) INTO total FROM project_leads.suppliers s WHERE s."archivedAt" IS NULL AND (k IS NULL OR s.id=k) AND (q='' OR strpos(lower(s.name||' '||array_to_string(s.brands,' ')),lower(q))>0);
  SELECT coalesce(jsonb_agg(to_jsonb(s)||jsonb_build_object('contacts',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.name,t.id),'[]') FROM project_leads.supplier_contacts t WHERE t."supplierId"=s.id AND t."archivedAt" IS NULL)) ORDER BY s.name,s.id),'[]') INTO items FROM (SELECT * FROM project_leads.suppliers s WHERE s."archivedAt" IS NULL AND (k IS NULL OR s.id=k) AND (q='' OR strpos(lower(s.name||' '||array_to_string(s.brands,' ')),lower(q))>0) ORDER BY s.name,s.id LIMIT n OFFSET o) s;
 ELSIF kind='supplierProducts' THEN
  IF NOT EXISTS(SELECT 1 FROM project_leads.suppliers WHERE id=k AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Supplier not found' USING ERRCODE='PT404';END IF;
  SELECT count(*) INTO total FROM project_leads.supplier_products s WHERE s."supplierId"=k AND s."archivedAt" IS NULL;
  SELECT coalesce(jsonb_agg((to_jsonb(s)-'lastPrice')||jsonb_build_object('lastPrice',trim_scale(s."lastPrice")::text,'product',project_leads.catalog_product_projection(p,true)) ORDER BY s.id),'[]') INTO items FROM (SELECT * FROM project_leads.supplier_products WHERE "supplierId"=k AND "archivedAt" IS NULL ORDER BY id LIMIT n OFFSET o) s JOIN project_leads.products p ON p.id=s."productId";
 ELSE
  SELECT id INTO mapping_id FROM project_leads.supplier_products WHERE "supplierId"=k AND "productId"=product;
  IF NOT FOUND THEN RAISE EXCEPTION 'Supplier product not found' USING ERRCODE='PT404';END IF;
  SELECT count(*) INTO total FROM project_leads.audit_logs WHERE "entityId"=mapping_id AND "entityType"='supplier_product' AND action IN ('supplier.product.saved','supplier.product.rfq.applied') AND "archivedAt" IS NULL;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'createdAt',a."createdAt",'action',a.action,'lastPrice',a.diff->'after'->>'lastPrice','currencyCode',a.diff->'after'->>'currencyCode','priceDate',a.diff->'after'->>'priceDate') ORDER BY a."createdAt" DESC,a.id DESC),'[]') INTO items FROM (SELECT * FROM project_leads.audit_logs WHERE "entityId"=mapping_id AND "entityType"='supplier_product' AND action IN ('supplier.product.saved','supplier.product.rfq.applied') AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT n OFFSET o) a;
 END IF;
 result:=c||jsonb_build_object('contract','project-leads-catalog-v1','kind',kind,'items',items,'count',total,'limit',n,'offset',o);
 IF kind IN ('products','suppliers') THEN
  result:=result||jsonb_build_object('categories',(SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY label,id),'[]') FROM project_leads.product_categories t WHERE "isActive" AND "archivedAt" IS NULL),
   'suppliers',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY name,id),'[]') FROM project_leads.suppliers WHERE status='active' AND "archivedAt" IS NULL),
   'units',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'label',label) ORDER BY code),'[]') FROM project_leads.units WHERE "isActive" AND "archivedAt" IS NULL),
   'currencies',(SELECT coalesce(jsonb_agg(jsonb_build_object('code',code,'name',name) ORDER BY code),'[]') FROM project_leads.currencies WHERE "isActive" AND "archivedAt" IS NULL));
 END IF;
 RETURN result;
END $pl$;

CREATE FUNCTION project_leads.catalog_write(w uuid,op text,k uuid,expected integer,f jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); actor_id uuid:=(c->'actor'->>'id')::uuid; stamp timestamptz:=clock_timestamp();
 p project_leads.products; old_p project_leads.products; s project_leads.suppliers; contact project_leads.supplier_contacts; sp project_leads.supplier_products; old_sp project_leads.supplier_products; cat project_leads.product_categories;
 receipt jsonb; audit_data jsonb; action_key text; entity text; record_id uuid; name_text text; brand_values text[]; days integer; status_text text;
 target_id uuid; target_version integer; ids uuid[]; lock_id uuid; n integer;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF f IS NULL OR jsonb_typeof(f)<>'object' OR op IS NULL THEN RAISE EXCEPTION 'Invalid catalog fields' USING ERRCODE='22023';END IF;
 IF op IN ('product.create','product.update','product.archive') THEN
  IF op<>'product.create' THEN
   SELECT * INTO old_p FROM project_leads.products WHERE id=k AND "archivedAt" IS NULL AND "isActive" FOR UPDATE;
   IF NOT FOUND OR expected IS DISTINCT FROM old_p.version THEN RAISE EXCEPTION 'Product missing or changed' USING ERRCODE='PT409';END IF;
  END IF;
  IF op='product.archive' THEN
   UPDATE project_leads.products SET "archivedAt"=stamp,"isActive"=false,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k RETURNING * INTO p;
  ELSE
   p:=project_leads.catalog_product_fields(f,old_p);
   IF op='product.create' THEN
    INSERT INTO project_leads.products(id,"partNo",description,brand,"categoryId","unitId","defaultSupplierId","listBuyingPrice","currencyCode","identityKey","createdById","updatedById","updatedAt")
    VALUES(gen_random_uuid(),p."partNo",p.description,p.brand,p."categoryId",p."unitId",p."defaultSupplierId",p."listBuyingPrice",p."currencyCode",p."identityKey",actor_id,actor_id,stamp) RETURNING * INTO p;
   ELSE
    UPDATE project_leads.products SET "partNo"=p."partNo",description=p.description,brand=p.brand,"categoryId"=p."categoryId","unitId"=p."unitId","defaultSupplierId"=p."defaultSupplierId","listBuyingPrice"=p."listBuyingPrice","currencyCode"=p."currencyCode","identityKey"=p."identityKey",version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k RETURNING * INTO p;
   END IF;
  END IF;
  receipt:=project_leads.catalog_product_projection(p,true);record_id:=p.id;entity:='product';action_key:='catalog.product.'||CASE op WHEN 'product.create' THEN 'created' WHEN 'product.update' THEN 'updated' ELSE 'archived' END;
  audit_data:=CASE WHEN op='product.update' THEN jsonb_build_object('before',project_leads.catalog_product_projection(old_p,true),'after',receipt) ELSE receipt END;
 ELSIF op IN ('category.create','category.update','category.archive') THEN
  IF op='category.create' THEN
   INSERT INTO project_leads.product_categories(id,key,label,"createdById","updatedById","updatedAt") VALUES(gen_random_uuid(),lower(project_leads.catalog_text(f,'key',64,true)),project_leads.catalog_text(f,'label',120,true),actor_id,actor_id,stamp) RETURNING * INTO cat;
  ELSE
   UPDATE project_leads.product_categories SET label=CASE WHEN op='category.update' THEN project_leads.catalog_text(f,'label',120,true) ELSE label END,
    "archivedAt"=CASE WHEN op='category.archive' THEN stamp ELSE "archivedAt" END,"isActive"=op<>'category.archive',version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k AND version=expected AND "archivedAt" IS NULL RETURNING * INTO cat;
   IF NOT FOUND THEN RAISE EXCEPTION 'Category missing or changed' USING ERRCODE='PT409';END IF;
  END IF;
  receipt:=to_jsonb(cat);record_id:=cat.id;entity:='product_category';action_key:='catalog.category.'||CASE op WHEN 'category.create' THEN 'created' WHEN 'category.update' THEN 'updated' ELSE 'archived' END;
 ELSIF op IN ('supplier.create','supplier.update','supplier.archive','contact.create','contact.update','supplierProduct.save','supplier.reassign') THEN
  IF op='supplier.reassign' THEN
   target_id:=(f->>'targetSupplierId')::uuid;target_version:=(f->>'targetVersion')::integer;
   SELECT array_agg(x::uuid) INTO ids FROM jsonb_array_elements_text(f->'productIds') x;
   IF target_id IS NULL OR target_id=k OR coalesce(cardinality(ids),0) NOT BETWEEN 1 AND 200 OR (SELECT count(DISTINCT x) FROM unnest(ids) x)<>cardinality(ids) THEN RAISE EXCEPTION 'Choose distinct products and a different supplier' USING ERRCODE='22023';END IF;
   FOR lock_id IN SELECT x FROM unnest(ARRAY[k,target_id]) x ORDER BY x LOOP
    PERFORM 1 FROM project_leads.suppliers WHERE id=lock_id AND version=CASE WHEN lock_id=k THEN expected ELSE target_version END AND "archivedAt" IS NULL AND (lock_id=k OR status='active') FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Supplier missing or changed' USING ERRCODE='PT409';END IF;
   END LOOP;
  END IF;
  IF op<>'supplier.create' THEN
   UPDATE project_leads.suppliers SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k AND version=expected AND "archivedAt" IS NULL RETURNING * INTO s;
   IF NOT FOUND THEN RAISE EXCEPTION 'Supplier missing or changed' USING ERRCODE='PT409';END IF;
  END IF;
  IF op IN ('supplier.create','supplier.update') THEN
   name_text:=project_leads.catalog_text(f,'name',200,true);
   IF jsonb_typeof(f->'brands') IS DISTINCT FROM 'array' OR jsonb_array_length(f->'brands')>100 OR EXISTS(SELECT 1 FROM jsonb_array_elements(f->'brands') x WHERE jsonb_typeof(x)<>'string' OR length(x#>>'{}')>120) THEN RAISE EXCEPTION 'Invalid brands' USING ERRCODE='22023';END IF;
   SELECT coalesce(array_agg(DISTINCT btrim(x)) FILTER(WHERE btrim(x)<>''),'{}') INTO brand_values FROM jsonb_array_elements_text(f->'brands') x;
   days:=nullif(f->>'leadTimeDays','')::integer;status_text:=coalesce(f->>'status',s.status,'active');
   IF days NOT BETWEEN 0 AND 3650 OR status_text NOT IN ('active','inactive') THEN RAISE EXCEPTION 'Invalid supplier status or lead time' USING ERRCODE='22023';END IF;
   IF op='supplier.create' THEN
    INSERT INTO project_leads.suppliers(id,name,"normalizedName",brands,"paymentTerms","leadTimeDays",notes,status,"createdById","updatedById","updatedAt")
     VALUES(gen_random_uuid(),name_text,lower(regexp_replace(name_text,'\s+',' ','g')),brand_values,project_leads.catalog_text(f,'paymentTerms',2000),days,project_leads.catalog_text(f,'notes',10000),status_text,actor_id,actor_id,stamp) RETURNING * INTO s;
   ELSE
    UPDATE project_leads.suppliers SET name=name_text,"normalizedName"=lower(regexp_replace(name_text,'\s+',' ','g')),brands=brand_values,"paymentTerms"=project_leads.catalog_text(f,'paymentTerms',2000),"leadTimeDays"=days,notes=project_leads.catalog_text(f,'notes',10000),status=status_text WHERE id=k RETURNING * INTO s;
   END IF;
   receipt:=to_jsonb(s);record_id:=s.id;entity:='supplier';action_key:=CASE op WHEN 'supplier.create' THEN 'supplier.created' ELSE 'supplier.updated' END;
  ELSIF op='supplier.archive' THEN
   UPDATE project_leads.suppliers SET status='archived',"archivedAt"=stamp WHERE id=k RETURNING * INTO s;
   receipt:=to_jsonb(s);record_id:=s.id;entity:='supplier';action_key:='supplier.archived';
  ELSIF op IN ('contact.create','contact.update') THEN
   target_id:=nullif(f->>'contactId','')::uuid;
   IF jsonb_typeof(f->'isPrimary') IS DISTINCT FROM 'boolean' OR (project_leads.catalog_text(f,'email',320) IS NOT NULL AND project_leads.catalog_text(f,'email',320) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') THEN RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023';END IF;
   IF (f->>'isPrimary')::boolean THEN UPDATE project_leads.supplier_contacts SET "isPrimary"=false,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE "supplierId"=k AND "archivedAt" IS NULL AND "isPrimary" AND id IS DISTINCT FROM target_id;END IF;
   IF op='contact.create' THEN
    INSERT INTO project_leads.supplier_contacts(id,"supplierId",name,"roleTitle",email,phone,"isPrimary","createdById","updatedById","updatedAt")
     VALUES(gen_random_uuid(),k,project_leads.catalog_text(f,'name',160,true),project_leads.catalog_text(f,'roleTitle',120),project_leads.catalog_text(f,'email',320),project_leads.catalog_text(f,'phone',60),(f->>'isPrimary')::boolean,actor_id,actor_id,stamp) RETURNING * INTO contact;
   ELSE
    UPDATE project_leads.supplier_contacts SET name=project_leads.catalog_text(f,'name',160,true),"roleTitle"=project_leads.catalog_text(f,'roleTitle',120),email=project_leads.catalog_text(f,'email',320),phone=project_leads.catalog_text(f,'phone',60),"isPrimary"=(f->>'isPrimary')::boolean,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=target_id AND "supplierId"=k AND version=(f->>'contactVersion')::integer AND "archivedAt" IS NULL RETURNING * INTO contact;
    IF NOT FOUND THEN RAISE EXCEPTION 'Contact missing or changed' USING ERRCODE='PT409';END IF;
   END IF;
   receipt:=jsonb_build_object('supplierVersion',s.version,'contact',to_jsonb(contact));record_id:=contact.id;entity:='supplier_contact';action_key:='supplier.contact.saved';
  ELSIF op='supplierProduct.save' THEN
   target_id:=(f->>'productId')::uuid;
   IF NOT EXISTS(SELECT 1 FROM project_leads.products WHERE id=target_id AND "isActive" AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Product unavailable' USING ERRCODE='22023';END IF;
   SELECT * INTO old_sp FROM project_leads.supplier_products WHERE "supplierId"=k AND "productId"=target_id FOR UPDATE;
   sp:=old_sp;
   IF f ? 'lastPrice' THEN sp."lastPrice":=CASE WHEN project_leads.catalog_text(f,'lastPrice',40) IS NULL THEN NULL ELSE project_leads.boq_input_decimal(f->>'lastPrice',true) END;END IF;
   IF f ? 'currencyCode' THEN sp."currencyCode":=upper(project_leads.catalog_text(f,'currencyCode',3));END IF;
   days:=nullif(f->>'leadTimeDays','')::integer;
   IF days NOT BETWEEN 0 AND 3650 OR (sp."lastPrice" IS NOT NULL AND sp."currencyCode" IS NULL) OR (sp."currencyCode" IS NOT NULL AND NOT EXISTS(SELECT 1 FROM project_leads.currencies WHERE code=sp."currencyCode" AND "isActive" AND "archivedAt" IS NULL)) THEN RAISE EXCEPTION 'Invalid supplier price or lead time' USING ERRCODE='22023';END IF;
   sp."priceDate":=CASE WHEN sp."lastPrice" IS NULL THEN NULL WHEN sp."lastPrice" IS DISTINCT FROM old_sp."lastPrice" OR sp."currencyCode" IS DISTINCT FROM old_sp."currencyCode" THEN current_date ELSE old_sp."priceDate" END;
   INSERT INTO project_leads.supplier_products(id,"supplierId","productId","supplierSku","leadTimeDays","lastPrice","currencyCode","priceDate","createdById","updatedById","updatedAt")
   VALUES(gen_random_uuid(),k,target_id,project_leads.catalog_text(f,'supplierSku',100),days,sp."lastPrice",sp."currencyCode",sp."priceDate",actor_id,actor_id,stamp)
   ON CONFLICT("supplierId","productId") DO UPDATE SET "supplierSku"=excluded."supplierSku","leadTimeDays"=excluded."leadTimeDays","lastPrice"=excluded."lastPrice","currencyCode"=excluded."currencyCode","priceDate"=excluded."priceDate","archivedAt"=NULL,version=project_leads.supplier_products.version+1,"updatedAt"=stamp,"updatedById"=actor_id RETURNING * INTO sp;
   receipt:=(to_jsonb(sp)-'lastPrice')||jsonb_build_object('lastPrice',trim_scale(sp."lastPrice")::text,'supplierVersion',s.version);
   audit_data:=jsonb_build_object('before',to_jsonb(old_sp),'after',receipt);record_id:=sp.id;entity:='supplier_product';action_key:='supplier.product.saved';
  ELSE
   UPDATE project_leads.suppliers SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=target_id;
   n:=0;
   FOR p IN SELECT * FROM project_leads.products WHERE id=ANY(ids) AND "defaultSupplierId"=k AND "isActive" AND "archivedAt" IS NULL ORDER BY id FOR UPDATE LOOP
    UPDATE project_leads.products SET "defaultSupplierId"=target_id,version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=p.id;
    INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt") VALUES(gen_random_uuid(),actor_id,'catalog.product.supplier.reassigned','product',p.id,jsonb_build_object('beforeSupplierId',k,'afterSupplierId',target_id),stamp,stamp);
    n:=n+1;
   END LOOP;
   IF n<>cardinality(ids) THEN RAISE EXCEPTION 'A selected product no longer belongs to this supplier' USING ERRCODE='PT409';END IF;
   RETURN c||jsonb_build_object('contract','project-leads-catalog-write-v1','operation',op,'record',jsonb_build_object('updated',n));
  END IF;
 ELSE RAISE EXCEPTION 'Invalid catalog operation' USING ERRCODE='22023';
 END IF;
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt") VALUES(gen_random_uuid(),actor_id,action_key,entity,record_id,coalesce(audit_data,receipt),stamp,stamp);
 RETURN c||jsonb_build_object('contract','project-leads-catalog-write-v1','operation',op,'record',receipt);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'Duplicate catalog identity or category key, including archived records' USING ERRCODE='PT409';
END $pl$;

CREATE FUNCTION project_leads.catalog_import(w uuid,txt text,mapping jsonb,header boolean,commit_rows boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); rows jsonb; cells jsonb; field record; f jsonb; p project_leads.products; empty_p project_leads.products; used integer[]:='{}'; identities text[]:='{}'; output jsonb:='[]'; col integer; idx integer:=0;
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF mapping IS NULL OR jsonb_typeof(mapping)<>'object' OR header IS NULL OR commit_rows IS NULL OR NOT(mapping ?& ARRAY['partNo','description','unit']) THEN RAISE EXCEPTION 'Map part number, description and unit' USING ERRCODE='22023';END IF;
 FOR field IN SELECT * FROM jsonb_each(mapping) LOOP
  IF field.key NOT IN ('partNo','brand','description','unit','listBuyingPrice','currencyCode') OR jsonb_typeof(field.value)<>'number' OR field.value::text !~ '^[0-9]{1,2}$' THEN RAISE EXCEPTION 'Invalid column mapping' USING ERRCODE='22023';END IF;
  col:=field.value::text::integer;IF col>=80 OR col=ANY(used) THEN RAISE EXCEPTION 'Map distinct columns' USING ERRCODE='22023';END IF;used:=array_append(used,col);
 END LOOP;
 rows:=project_leads.boq_clipboard_rows(txt);IF header THEN rows:=rows-0;END IF;
 IF jsonb_array_length(rows) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Paste 1 to 200 data rows' USING ERRCODE='22023';END IF;
 FOR cells IN SELECT value FROM jsonb_array_elements(rows) LOOP
  idx:=idx+1;f:='{}';
  FOR field IN SELECT * FROM jsonb_each(mapping) LOOP
   col:=field.value::text::integer;
   IF col>=jsonb_array_length(cells) THEN RAISE EXCEPTION 'Data row % is missing a mapped column',idx USING ERRCODE='22023';END IF;
   f:=f||jsonb_build_object(field.key,cells->col);
  END LOOP;
  p:=project_leads.catalog_product_fields(f,empty_p);
  IF p."identityKey"=ANY(identities) OR EXISTS(SELECT 1 FROM project_leads.products WHERE "identityKey"=p."identityKey") THEN RAISE EXCEPTION 'Duplicate catalog identity on data row %',idx USING ERRCODE='PT409';END IF;
  identities:=array_append(identities,p."identityKey");
  output:=output||jsonb_build_array(jsonb_build_object('partNo',p."partNo",'brand',p.brand,'description',p.description,'unit',(SELECT code FROM project_leads.units WHERE id=p."unitId"),'listBuyingPrice',trim_scale(p."listBuyingPrice")::text,'currencyCode',p."currencyCode"));
 END LOOP;
 IF commit_rows THEN
  FOR f IN SELECT value FROM jsonb_array_elements(output) LOOP
   PERFORM project_leads.catalog_write(w,'product.create',NULL,NULL,f);
  END LOOP;
 END IF;
 RETURN c||jsonb_build_object('contract','project-leads-catalog-import-v1','count',idx,'rows',output,'committed',commit_rows);
END $pl$;

CREATE OR REPLACE FUNCTION project_leads.boq_line_projection(line jsonb,commercial boolean) RETURNS jsonb
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $pl$
 SELECT jsonb_build_object('id',line->'id','version',line->'version','position',line->'position',
 'section',line->'section','description',line->'description','modelPartNo',line->'modelPartNo',
 'quantity',line->'quantity','unit',jsonb_build_object('id',line->'unit'->'id','code',line->'unit'->'code','label',line->'unit'->'label'),
 'note',line->'note','noteFlag',line->'noteFlag','pricingState',line->'pricingState',
 'sellingUnitPrice',line->'sellingUnitPrice','sellingTotal',line->'sellingTotal')
 || CASE WHEN line->>'catalogProductId' IS NOT NULL THEN jsonb_build_object('catalogProductId',line->'catalogProductId') ELSE '{}'::jsonb END
 || CASE WHEN commercial AND line->>'supplierId' IS NOT NULL THEN jsonb_build_object('supplierId',line->'supplierId') ELSE '{}'::jsonb END
 || CASE WHEN commercial THEN jsonb_build_object('buyingPrice',line->'buyingPrice','buyingCurrencyCode',line->'buyingCurrencyCode',
 'priceRecordedAt',line->'priceRecordedAt','stalePrice',line->'stalePrice','costTotal',line->'costTotal',
 'marginTotal',line->'marginTotal','marginPct',line->'marginPct') ELSE '{}'::jsonb END
$pl$;

CREATE OR REPLACE FUNCTION project_leads.boq_workspace_internal(w uuid,k uuid,n integer,o integer,force_commercial boolean,override_dates jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w); commercial boolean:=force_commercial OR (c->'actor'->>'commercial')::boolean;
 l project_leads.leads%ROWTYPE; row_data record; latest jsonb; price_dates jsonb; price_date text;
 base_code text; quote_code text; minor integer; markup_text text; markup numeric; stale_text text; stale_days integer;
 as_of timestamptz:=statement_timestamp(); day date:=(as_of AT TIME ZONE 'UTC')::date;
 price_state text; converted numeric; sell_unit numeric; cost_line numeric; sell_line numeric; margin_line numeric; margin_pct numeric;
 cost_sum numeric:=0; sell_sum numeric:=0; margin_sum numeric; pending integer:=0; missing integer:=0; priced integer:=0;
 count_lines integer:=0; lines jsonb:='[]'::jsonb; line jsonb; totals jsonb; sections jsonb; locked boolean;
BEGIN
 IF n IS NULL OR n<1 OR (NOT force_commercial AND n>100) OR o IS NULL OR o<0 THEN
  RAISE EXCEPTION 'Invalid BOQ page' USING ERRCODE='22023'; END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404'; END IF;
 SELECT value#>>'{}' INTO base_code FROM project_leads.settings WHERE key='base_currency' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 base_code:=coalesce(base_code,'PHP'); quote_code:=coalesce(l."quoteCurrencyCode",base_code);
 SELECT "minorUnit" INTO minor FROM project_leads.currencies WHERE code=quote_code AND "isActive" AND "archivedAt" IS NULL;
 IF NOT FOUND OR minor NOT BETWEEN 0 AND 4 THEN RAISE EXCEPTION 'Choose an active quote currency' USING ERRCODE='22023'; END IF;
 SELECT value#>>'{}' INTO markup_text FROM project_leads.settings WHERE key='markup_pct' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 markup_text:=coalesce(markup_text,'35');
 IF markup_text !~ '^[0-9]{1,3}(\.[0-9]{1,4})?$' THEN RAISE EXCEPTION 'Invalid global markup' USING ERRCODE='22023'; END IF;
 markup:=markup_text::numeric;
 SELECT value#>>'{}' INTO stale_text FROM project_leads.settings WHERE key='boq_stale_price_days' AND "archivedAt" IS NULL
 AND "effectiveFrom"<=as_of ORDER BY "effectiveFrom" DESC,id DESC LIMIT 1;
 stale_text:=coalesce(stale_text,'90');
 IF stale_text !~ '^[0-9]{1,4}$' OR stale_text::integer NOT BETWEEN 1 AND 3650 THEN
  RAISE EXCEPTION 'Invalid global price-age setting' USING ERRCODE='22023'; END IF;
 stale_days:=stale_text::integer;
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision'
 AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO price_dates
 FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 IF override_dates IS NOT NULL THEN price_dates:=override_dates; END IF;
 FOR row_data IN SELECT b.*,u.code unit_code,u.label unit_label FROM project_leads.boq_lines b
 JOIN project_leads.units u ON u.id=b."unitId"
 WHERE b."leadId"=k AND b."archivedAt" IS NULL ORDER BY b.position,b.id LOOP
  count_lines:=count_lines+1;
  converted:=NULL; sell_unit:=NULL; cost_line:=NULL; sell_line:=NULL; margin_line:=NULL; margin_pct:=NULL;
  IF row_data."buyingPrice" IS NULL OR row_data."buyingCurrencyCode" IS NULL THEN
   price_state:='PENDING_PRICE'; pending:=pending+1;
  ELSE
   IF row_data.quantity<=0 OR row_data."buyingPrice"<0 THEN RAISE EXCEPTION 'Invalid BOQ quantity or price' USING ERRCODE='22023'; END IF;
   converted:=project_leads.boq_convert(row_data."buyingPrice",row_data."buyingCurrencyCode",quote_code,base_code,day);
   IF converted IS NULL THEN price_state:='MISSING_FX'; missing:=missing+1;
   ELSE
    price_state:='PRICED'; priced:=priced+1;
    sell_unit:=project_leads.boq_decimal(converted*project_leads.boq_decimal(1+markup/100));
    cost_line:=project_leads.boq_convert(project_leads.boq_decimal(row_data."buyingPrice"*row_data.quantity),row_data."buyingCurrencyCode",quote_code,base_code,day);
    sell_line:=round(project_leads.boq_decimal(sell_unit*row_data.quantity),minor);
    margin_line:=project_leads.boq_decimal(sell_line-cost_line);
    margin_pct:=CASE WHEN sell_line=0 THEN 0 ELSE project_leads.boq_decimal(project_leads.boq_decimal(round(margin_line,80)/sell_line)*100) END;
    cost_sum:=project_leads.boq_decimal(cost_sum+cost_line);
    sell_sum:=project_leads.boq_decimal(sell_sum+sell_line);
   END IF;
  END IF;
  IF count_lines>o AND count_lines::bigint<=o::bigint+n THEN
   price_date:=price_dates->>row_data.id::text;
   line:=jsonb_build_object('id',row_data.id,'version',row_data.version,'position',row_data.position,'section',row_data.section,
    'description',row_data.description,'modelPartNo',row_data."modelPartNo",'catalogProductId',row_data."catalogProductId",'supplierId',row_data."supplierId",'quantity',trim_scale(row_data.quantity)::text,
    'unit',jsonb_build_object('id',row_data."unitId",'code',row_data.unit_code,'label',row_data.unit_label),
    'note',row_data.note,'noteFlag',row_data."noteFlag",'buyingPrice',trim_scale(row_data."buyingPrice")::text,
    'buyingCurrencyCode',row_data."buyingCurrencyCode",'priceRecordedAt',price_date,
    'stalePrice',row_data."buyingPrice" IS NOT NULL AND (price_date IS NULL OR as_of-price_date::timestamptz>stale_days*interval '1 day'),
    'pricingState',price_state,'sellingUnitPrice',trim_scale(sell_unit)::text,'sellingTotal',sell_line::text,
    'costTotal',trim_scale(cost_line)::text,'marginTotal',trim_scale(margin_line)::text,'marginPct',trim_scale(margin_pct)::text);
   lines:=lines||jsonb_build_array(project_leads.boq_line_projection(line,commercial));
  END IF;
 END LOOP;
 margin_sum:=project_leads.boq_decimal(sell_sum-cost_sum);
 totals:=jsonb_build_object('sellingTotal',round(sell_sum,minor)::text,'costTotal',round(cost_sum,minor)::text,
 'marginTotal',round(margin_sum,minor)::text,'marginPct',CASE WHEN sell_sum=0 THEN '0.00' ELSE
 round(project_leads.boq_decimal(project_leads.boq_decimal(round(margin_sum,80)/sell_sum)*100),2)::text END,
 'pending',pending,'missingFx',missing,'priced',priced,'ready',count_lines>0 AND pending=0 AND missing=0);
 SELECT "defaultSections" INTO sections FROM project_leads.discipline_templates WHERE id=l."disciplineTemplateId";
 SELECT EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over')
 OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) INTO locked;
 RETURN c||jsonb_build_object('contract','project-leads-boq-v1','leadId',k,'version',l.version,
 'overview',project_leads.read_lead_overview(w,k)->'lead','commercial',commercial,'admin',c->'actor'->>'role'='admin',
 'locked',locked,'currencyCode',quote_code,'calculatedAt',as_of,'staleDays',stale_days,'lines',lines,'lineCount',count_lines,'offset',o,'limit',n,
 'totals',project_leads.boq_totals_projection(totals,commercial),'suggestedSections',coalesce(sections,'[]'::jsonb),
 'issuedQuotes',(SELECT count(*) FROM project_leads.quotes WHERE "leadId"=k AND "archivedAt" IS NULL AND "sentAt" IS NOT NULL))
 ||CASE WHEN commercial THEN jsonb_build_object('markupPct',trim_scale(markup)::text) ELSE '{}'::jsonb END;
END $pl$;


CREATE FUNCTION project_leads.add_catalog_boq(w uuid,k uuid,expected integer,product_id uuid,include_price boolean) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $pl$
DECLARE c jsonb:=project_leads.signed_context(w);actor_id uuid:=(c->'actor'->>'id')::uuid;
 l project_leads.leads%ROWTYPE;h project_leads.handovers%ROWTYPE;stamp timestamptz;audit_stamp timestamptz;
 latest jsonb;dates jsonb;snapshot jsonb;receipt uuid:=gen_random_uuid();changed integer;
 p project_leads.products;line_id uuid:=gen_random_uuid();supplier_id uuid;buy numeric;currency text;max_pos integer;op text:='catalog';
BEGIN
 IF NOT (c->'actor'->>'commercial')::boolean THEN RAISE EXCEPTION 'Commercial context required' USING ERRCODE='42501';END IF;
 IF expected IS NULL OR include_price IS NULL OR product_id IS NULL THEN RAISE EXCEPTION 'Invalid catalog selection' USING ERRCODE='22023';END IF;
 SELECT * INTO l FROM project_leads.leads WHERE id=k AND "archivedAt" IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Lead unavailable' USING ERRCODE='PT404';END IF;
 IF l.version<>expected THEN RAISE EXCEPTION 'The BOQ or lead changed. Reload before saving.' USING ERRCODE='PT409';END IF;
 IF EXISTS(SELECT 1 FROM project_leads.stage_definitions WHERE id=l."stageId" AND key='handed_over') OR EXISTS(SELECT 1 FROM project_leads.handovers WHERE "leadId"=k AND "completedAt" IS NOT NULL AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Handover is completed. Reopen it before changing BOQ.' USING ERRCODE='PT409';END IF;
 SELECT * INTO p FROM project_leads.products WHERE id=product_id AND "isActive" AND "archivedAt" IS NULL FOR SHARE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM project_leads.units WHERE id=p."unitId" AND "isActive" AND "archivedAt" IS NULL) THEN RAISE EXCEPTION 'Product or unit unavailable' USING ERRCODE='22023';END IF;
 SELECT id INTO supplier_id FROM project_leads.suppliers WHERE id=p."defaultSupplierId" AND status='active' AND "archivedAt" IS NULL;
 IF include_price AND p."listBuyingPrice" IS NOT NULL AND p."currencyCode" IS NOT NULL THEN buy:=p."listBuyingPrice";currency:=p."currencyCode";END IF;
 stamp:=clock_timestamp();
 SELECT diff INTO latest FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision' AND "archivedAt" IS NULL ORDER BY "createdAt" DESC,id DESC LIMIT 1;
 SELECT coalesce(jsonb_object_agg(value->>'id',value->'priceRecordedAt'),'{}'::jsonb) INTO dates FROM jsonb_array_elements(coalesce(latest->'lines','[]'::jsonb));
 SELECT coalesce(max(position),0) INTO max_pos FROM project_leads.boq_lines WHERE "leadId"=k;
 INSERT INTO project_leads.boq_lines(id,"leadId",position,description,"modelPartNo",quantity,"unitId",note,"catalogProductId","supplierId","buyingPrice","buyingCurrencyCode","priceStatus","createdById","updatedAt","updatedById")
 VALUES(line_id,k,max_pos+1,p.description,p."partNo",1,p."unitId",'',p.id,supplier_id,buy,currency,CASE WHEN buy IS NULL THEN 'PENDING'::project_leads.boq_price_status ELSE 'PRICED'::project_leads.boq_price_status END,actor_id,stamp,actor_id);
 dates:=dates||jsonb_build_object(line_id::text,NULL);
 UPDATE project_leads.leads SET version=version+1,"updatedAt"=stamp,"updatedById"=actor_id WHERE id=k;
 SELECT * INTO h FROM project_leads.handovers WHERE "leadId"=k AND "archivedAt" IS NULL AND "completedAt" IS NULL FOR UPDATE;
 IF FOUND THEN
  UPDATE project_leads.handover_checklist_items i SET "isComplete"=false,"completedAt"=NULL,"completedById"=NULL,"updatedAt"=stamp,"updatedById"=actor_id,version=i.version+1
  FROM project_leads.checklist_item_defs d WHERE i."handoverId"=h.id AND i."definitionId"=d.id AND i."archivedAt" IS NULL AND i."isComplete" AND (d."autoCheckRule"='procurement_list_generated' OR d.key='scope_boq_approved');
  GET DIAGNOSTICS changed=ROW_COUNT;
  IF changed>0 OR h."procurementListGeneratedAt" IS NOT NULL THEN
   UPDATE project_leads.handovers SET "procurementListGeneratedAt"=NULL,"updatedAt"=stamp,"updatedById"=actor_id,version=version+1 WHERE id=h.id;
   INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"updatedAt") VALUES(gen_random_uuid(),actor_id,'handover.procurement.invalidated','handover',h.id,jsonb_build_object('reason','BOQ changed','scopeChanged',true,'previousGeneration',h."procurementListGeneratedAt"),stamp);
  END IF;
 END IF;
 snapshot:=project_leads.boq_workspace_internal(w,k,2147483647,0,true,dates);
 SELECT greatest(clock_timestamp(),coalesce(max("createdAt")+interval '1 millisecond',stamp)) INTO audit_stamp FROM project_leads.audit_logs WHERE "entityId"=k AND "entityType"='boq_revision' AND action='boq.revision';
 INSERT INTO project_leads.audit_logs(id,"actorId",action,"entityType","entityId",diff,"createdAt","updatedAt")
 VALUES(receipt,actor_id,'boq.revision','boq_revision',k,jsonb_build_object('version',snapshot->'version','currencyCode',snapshot->'currencyCode','markupPct',snapshot->'markupPct','calculatedAt',snapshot->'calculatedAt','staleDays',snapshot->'staleDays','lines',snapshot->'lines','totals',snapshot->'totals','operation',op),audit_stamp,audit_stamp);
 RETURN project_leads.read_boq(w,k,25,0)||jsonb_build_object('catalogMutation',jsonb_build_object('productId',product_id,'lineId',line_id,'leadId',k,'version',expected+1,'revisionId',receipt));
END $pl$;

CREATE FUNCTION public.project_leads_catalog_v1(p_workspace_id uuid,p_kind text,p_id uuid DEFAULT NULL,p_product_id uuid DEFAULT NULL,p_query text DEFAULT '',p_limit integer DEFAULT 25,p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.catalog_read(p_workspace_id,p_kind,p_id,p_product_id,p_query,p_limit,p_offset) $pl$;
CREATE FUNCTION public.project_leads_catalog_write_v1(p_workspace_id uuid,p_operation text,p_id uuid DEFAULT NULL,p_expected_version integer DEFAULT NULL,p_fields jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.catalog_write(p_workspace_id,p_operation,p_id,p_expected_version,p_fields) $pl$;
CREATE FUNCTION public.project_leads_catalog_import_v1(p_workspace_id uuid,p_text text,p_mapping jsonb,p_has_header boolean,p_commit boolean DEFAULT false) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.catalog_import(p_workspace_id,p_text,p_mapping,p_has_header,p_commit) $pl$;
CREATE FUNCTION public.project_leads_boq_catalog_v1(p_workspace_id uuid,p_lead_id uuid,p_expected_version integer,p_product_id uuid,p_include_price boolean) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.add_catalog_boq(p_workspace_id,p_lead_id,p_expected_version,p_product_id,p_include_price) $pl$;
CREATE OR REPLACE FUNCTION public.project_leads_configuration_v1(p_workspace_id uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $pl$ SELECT project_leads.read_configuration(p_workspace_id)||jsonb_build_object('engineeringWorkspace',true,'engineeringLifecycle',true,'boqWorkspace',true,'boqLineLifecycle',true,'boqCommercialConfiguration',true,'boqBulkLifecycle',true,'catalogLifecycle',true) $pl$;
REVOKE ALL ON FUNCTION project_leads.catalog_text(jsonb,text,integer,boolean),project_leads.catalog_product_fields(jsonb,project_leads.products),project_leads.catalog_product_projection(project_leads.products,boolean),project_leads.catalog_read(uuid,text,uuid,uuid,text,integer,integer),project_leads.catalog_write(uuid,text,uuid,integer,jsonb),project_leads.catalog_import(uuid,text,jsonb,boolean,boolean),project_leads.add_catalog_boq(uuid,uuid,integer,uuid,boolean),public.project_leads_catalog_v1(uuid,text,uuid,uuid,text,integer,integer),public.project_leads_catalog_write_v1(uuid,text,uuid,integer,jsonb),public.project_leads_catalog_import_v1(uuid,text,jsonb,boolean,boolean),public.project_leads_boq_catalog_v1(uuid,uuid,integer,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION project_leads.catalog_read(uuid,text,uuid,uuid,text,integer,integer),project_leads.catalog_write(uuid,text,uuid,integer,jsonb),project_leads.catalog_import(uuid,text,jsonb,boolean,boolean),project_leads.add_catalog_boq(uuid,uuid,integer,uuid,boolean),public.project_leads_catalog_v1(uuid,text,uuid,uuid,text,integer,integer),public.project_leads_catalog_write_v1(uuid,text,uuid,integer,jsonb),public.project_leads_catalog_import_v1(uuid,text,jsonb,boolean,boolean),public.project_leads_boq_catalog_v1(uuid,uuid,integer,uuid,boolean) TO authenticated;
COMMIT;
