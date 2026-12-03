-- Canonicalize ACL item order: ACL arrays are sets, so GRANT statement order is not a schema difference.
-- CP-TT-CRM-02A.8 deterministic application-schema fingerprint.
-- Read-only. Compares application-owned schema objects; excludes row data and
-- PostgreSQL-internal triggers. Also includes non-internal auth-schema triggers only.
-- Run identically against production and replay.
WITH target_schemas AS (
  SELECT unnest(ARRAY['public','private','agt','dda','toolbox_private','pdl_booking','watchdog_board','huly_rewrite','wm_internal']::text[]) AS name
  -- Include the native schema once installed; preserve pre-activation baseline scope.
  UNION SELECT nspname::text FROM pg_namespace WHERE nspname='intracom'
),
object_rows AS (
  SELECT 'schema'::text AS category,n.nspname::text AS schema_name,n.nspname::text AS object_name,
         coalesce((SELECT '{' || string_agg(acl_item::text, ',' ORDER BY acl_item::text) || '}' FROM unnest(coalesce(n.nspacl,acldefault('n'::"char",n.nspowner))) AS acl_item),'{}') AS definition
  FROM pg_namespace n JOIN target_schemas s ON s.name=n.nspname

  UNION ALL
  SELECT 'relation',n.nspname::text,c.relname::text,
         concat_ws('|',c.relkind::text,c.relpersistence::text,c.relrowsecurity::text,
           c.relforcerowsecurity::text,c.relispartition::text,coalesce(pg_get_expr(c.relpartbound,c.oid),''),
           coalesce(array_to_string(c.reloptions,','),''),
           coalesce((SELECT '{' || string_agg(acl_item::text, ',' ORDER BY acl_item::text) || '}' FROM unnest(coalesce(c.relacl,acldefault(CASE WHEN c.relkind='S' THEN 'S'::"char" ELSE 'r'::"char" END,c.relowner))) AS acl_item),'{}'),
           CASE WHEN c.relkind IN ('v','m') THEN coalesce(pg_get_viewdef(c.oid,true),'') ELSE '' END)
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  JOIN target_schemas s ON s.name=n.nspname
  WHERE c.relkind IN ('r','p','v','m','S','f')

  UNION ALL
  SELECT 'column',n.nspname::text,c.relname::text||'.'||lpad(a.attnum::text,4,'0')||'.'||a.attname::text,
         concat_ws('|',a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull::text,
           coalesce(pg_get_expr(d.adbin,d.adrelid),''),a.attidentity::text,a.attgenerated::text,
           coalesce(coll.collname,''),a.attstorage::text,a.attcompression::text)
  FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  JOIN target_schemas s ON s.name=n.nspname
  LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
  LEFT JOIN pg_collation coll ON coll.oid=a.attcollation
  WHERE a.attnum>0 AND NOT a.attisdropped AND c.relkind IN ('r','p','v','m','f')

  UNION ALL
  SELECT 'constraint',coalesce(rn.nspname,tn.nspname)::text,coalesce(rc.relname::text,t.typname::text)||'.'||con.conname::text,
         concat_ws('|',con.contype::text,pg_get_constraintdef(con.oid,true),con.convalidated::text,
           con.condeferrable::text,con.condeferred::text,con.conislocal::text,con.coninhcount::text)
  FROM pg_constraint con
  LEFT JOIN pg_class rc ON rc.oid=con.conrelid LEFT JOIN pg_namespace rn ON rn.oid=rc.relnamespace
  LEFT JOIN pg_type t ON t.oid=con.contypid LEFT JOIN pg_namespace tn ON tn.oid=t.typnamespace
  WHERE rn.nspname IN (SELECT name FROM target_schemas) OR tn.nspname IN (SELECT name FROM target_schemas)

  UNION ALL
  SELECT 'index',n.nspname::text,idx.relname::text,
         concat_ws('|',pg_get_indexdef(i.indexrelid),i.indisunique::text,i.indisprimary::text,
           i.indisvalid::text,i.indisready::text,i.indislive::text,i.indimmediate::text,i.indnullsnotdistinct::text)
  FROM pg_index i JOIN pg_class tbl ON tbl.oid=i.indrelid JOIN pg_namespace n ON n.oid=tbl.relnamespace
  JOIN pg_class idx ON idx.oid=i.indexrelid JOIN target_schemas s ON s.name=n.nspname

  UNION ALL
  SELECT 'routine',n.nspname::text,p.proname::text||'('||pg_get_function_identity_arguments(p.oid)||')',
         concat_ws('|',p.prokind::text,pg_get_functiondef(p.oid),p.provolatile::text,p.proisstrict::text,
           p.prosecdef::text,p.proleakproof::text,p.proparallel::text,coalesce(p.proconfig::text,''),
           coalesce((SELECT '{' || string_agg(acl_item::text, ',' ORDER BY acl_item::text) || '}' FROM unnest(coalesce(p.proacl,acldefault('f'::"char",p.proowner))) AS acl_item),'{}'))
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN target_schemas s ON s.name=n.nspname
  WHERE p.prokind IN ('f','p','w')

  UNION ALL
  SELECT 'trigger',n.nspname::text,c.relname::text||'.'||t.tgname::text,
         concat_ws('|',pg_get_triggerdef(t.oid,true),t.tgenabled::text)
  FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
  JOIN target_schemas s ON s.name=n.nspname
  WHERE NOT t.tgisinternal

  UNION ALL
  SELECT 'trigger','auth'::text,c.relname::text||'.'||t.tgname::text,
         concat_ws('|',pg_get_triggerdef(t.oid,true),t.tgenabled::text)
  FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='auth' AND NOT t.tgisinternal

  UNION ALL
  SELECT 'policy',schemaname::text,tablename::text||'.'||policyname::text,
         concat_ws('|',permissive,roles::text,cmd,coalesce(qual,''),coalesce(with_check,''))
  FROM pg_policies WHERE schemaname IN (SELECT name FROM target_schemas)

  UNION ALL
  SELECT 'type',n.nspname::text,t.typname::text,
         concat_ws('|',t.typtype::text,format_type(t.oid,NULL),t.typnotnull::text,
           coalesce(format_type(nullif(t.typbasetype,0),t.typtypmod),''),
           coalesce((SELECT string_agg(e.enumlabel,',' ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid),''),
           coalesce(t.typdefault,''))
  FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace JOIN target_schemas s ON s.name=n.nspname
  WHERE t.typtype IN ('e','d','r','m')

  UNION ALL
  SELECT 'sequence',n.nspname::text,c.relname::text,
         concat_ws('|',q.seqtypid::regtype::text,q.seqstart::text,q.seqincrement::text,q.seqmin::text,
           q.seqmax::text,q.seqcache::text,q.seqcycle::text,
           coalesce((SELECT format('%s.%s',dep.refobjid::regclass,a.attname)
             FROM pg_attribute a WHERE a.attrelid=dep.refobjid AND a.attnum=dep.refobjsubid), ''))
  FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN target_schemas s ON s.name=n.nspname
  JOIN pg_sequence q ON q.seqrelid=c.oid
  LEFT JOIN pg_depend dep ON dep.classid='pg_class'::regclass AND dep.objid=c.oid
    AND dep.refclassid='pg_class'::regclass AND dep.deptype IN ('a','i')

  UNION ALL
  SELECT 'default_privilege',coalesce(n.nspname,'*')::text,r.rolname::text||'.'||d.defaclobjtype::text,
         coalesce((SELECT '{' || string_agg(acl_item::text, ',' ORDER BY acl_item::text) || '}' FROM unnest(coalesce(d.defaclacl,acldefault(d.defaclobjtype,r.oid))) AS acl_item),'{}')
  FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
  WHERE d.defaclnamespace=0 OR n.nspname IN (SELECT name FROM target_schemas)

  UNION ALL
  SELECT 'extension',n.nspname::text,e.extname::text,concat_ws('|',e.extname,n.nspname,e.extversion)
  FROM pg_extension e JOIN pg_namespace n ON n.oid=e.extnamespace
  WHERE e.extname NOT IN ('hypopg','index_advisor')
),
environment_extension_members AS (
  SELECT e.extname,d.classid,d.objid
  FROM pg_extension e JOIN pg_depend d
    ON d.refclassid='pg_extension'::regclass AND d.refobjid=e.oid AND d.deptype='e'
  WHERE e.extname IN ('hypopg','index_advisor')
),
environment_extension_application_dependencies AS (
  SELECT count(*)::int AS dependency_count
  FROM environment_extension_members m
  JOIN pg_depend dep ON dep.refclassid=m.classid AND dep.refobjid=m.objid
  LEFT JOIN pg_class c ON dep.classid='pg_class'::regclass AND c.oid=dep.objid
  LEFT JOIN pg_proc p ON dep.classid='pg_proc'::regclass AND p.oid=dep.objid
  LEFT JOIN pg_type t ON dep.classid='pg_type'::regclass AND t.oid=dep.objid
  LEFT JOIN pg_namespace n ON n.oid=coalesce(c.relnamespace,p.pronamespace,t.typnamespace)
  JOIN target_schemas s ON s.name=n.nspname
  WHERE dep.deptype <> 'e'
),
grouped AS (
  SELECT category,schema_name,count(*)::int AS object_count,
         md5(string_agg(object_name||E'\x1f'||definition,E'\x1e' ORDER BY object_name,definition)) AS digest
  FROM object_rows GROUP BY category,schema_name
)
SELECT jsonb_pretty(jsonb_build_object(
  'schemas',(SELECT jsonb_agg(name ORDER BY name) FROM target_schemas),
  'auth_trigger_scope','auth non-internal triggers only',
  'environment_extensions_excluded',to_jsonb(ARRAY['hypopg','index_advisor']::text[]),
  'environment_extension_application_dependency_count',(SELECT dependency_count FROM environment_extension_application_dependencies),
  'fingerprints',(SELECT jsonb_agg(jsonb_build_object('category',category,'schema',schema_name,'count',object_count,'md5',digest)
    ORDER BY category,schema_name) FROM grouped),
  'totals',(SELECT jsonb_object_agg(category,total_count)
    FROM (SELECT category,sum(object_count)::int AS total_count FROM grouped GROUP BY category) t)
)) AS fingerprint;
