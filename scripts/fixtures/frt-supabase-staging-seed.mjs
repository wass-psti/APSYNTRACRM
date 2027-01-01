import assert from 'node:assert/strict';
import { createHash, randomUUID, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(file, 'utf8');
const ws = '00000000-0000-4000-8000-000000000001';
const companies = ['WAO','WASS','PSTI'];

function definition(sql, name) {
  const begin = sql.search(new RegExp('CREATE (?:OR REPLACE )?FUNCTION ' + name.replace('.', '\\.') + '\\(', 'i'));
  assert.ok(begin >= 0, name);
  const body = sql.slice(begin).match(/\bAS\s+(\$\w*\$)[\s\S]*?\1\s*;/i);
  assert.ok(body, name);
  return sql.slice(begin, begin + body.index + body[0].length);
}

export async function seed(db, api, adminKey) {
  const scan = await db.query(`select count(*)::int as n from public.profiles`).catch(e => {
    if (e.code !== '42P01') throw e;
    return {rows:[{n:0}]};
  });
  assert.equal(scan.rows[0].n, 0, 'Disposable database must be fresh');
  const email = 'frt-'+randomUUID().slice(0,8)+'@fixture.invalid';
  const password = 'Disposable-' + randomBytes(14).toString('hex');
  const created = await fetch(api + '/auth/v1/admin/users', {
    method: 'POST',
    headers: {apikey:adminKey, Authorization:'Bearer '+adminKey, 'Content-Type':'application/json'},
    body: JSON.stringify({email,password,email_confirm:true}),
  });
  assert.ok(created.ok, 'Supabase Auth disposable user creation: ' + created.status);
  const actor = (await created.json()).id;
  assert.match(actor, /^[0-9a-f-]{36}$/);
  const peerEmail='frt-peer-'+randomUUID().slice(0,8)+'@fixture.invalid';
  const peerPassword='Disposable-'+randomBytes(14).toString('hex');
  const peerCreated=await fetch(api+'/auth/v1/admin/users',{
    method:'POST',
    headers:{apikey:adminKey,Authorization:'Bearer '+adminKey,'Content-Type':'application/json'},
    body:JSON.stringify({email:peerEmail,password:peerPassword,email_confirm:true}),
  });
  assert.ok(peerCreated.ok,'Supabase Auth disposable peer creation: '+peerCreated.status);
  const peer=(await peerCreated.json()).id;
  assert.match(peer,/^[0-9a-f-]{36}$/);

  const lifecycle = read('scripts/cp-frt-flow03g-disposable-lifecycle-acceptance.sh').split('# Run the two-connection')[0];
  for (const match of lifecycle.matchAll(/^psql_in -[q1] <<'SQL'\n([\s\S]*?)^SQL$|^psql_in (?:-[q1] )?< (\S+)$/gm)) {
    const [,inline,file] = match;
    if (file?.startsWith('sql/tests/') && !/(?:setup|fixture|ci03)/.test(file)) continue;
    let sql = inline ?? read(file);
    if (inline?.includes('CREATE ROLE anon')) {
      sql = sql.replace(/^CREATE ROLE .*;\n/gm,'')
        .replace(/^CREATE SCHEMA auth;\n/m,'')
        .replace(/^CREATE TABLE auth\.users[^\n]+\n/m,'')
        .replace(/^CREATE OR REPLACE FUNCTION auth\.uid\(\)[\s\S]*?\$fn\$;/m,'')
        .replace(/^INSERT INTO auth\.users[\s\S]+?;/m,'');
    }
    if (file?.includes('cp-frt-liquidation-01a2-fixture')) {
      sql = sql.replace(/^CREATE SCHEMA storage;\n/m,'').replace(/^CREATE TABLE storage\.objects[^\n]+\n/m,'');
    }
    try { await db.query(sql); } catch(e) { throw Error('Fixture step '+(file||'inline')+': '+e.message); }
  }
  await db.query(read('supabase/migrations/20261216180002_cp_frt_approval_workflow_02a.sql'));
  await db.query(read('supabase/migrations/20261217064138_cp_frt_transfer_confirmation_plain_text_01a.sql'));
  const module = read('supabase/migrations/20261031012212_cp_frt_sec08_crm_platform_role_activation.sql');
  const workspace = read('supabase/migrations/20261110155627_cp_ws01_atomic_signed_workspace_selection_activation.sql');
  const session = read('supabase/migrations/20261103024034_cp_board_config01_protected_columns_views_v2.sql');
  const baseline = read('supabase/migrations/20260929015312_frt_workspace_integration.sql');
  const restore = read('supabase/tests/m45-replay/fixtures/20261203100002_cp_tt_replay_production_routine_catalog_delta.sql');
  await db.query(`
    CREATE TABLE public.profiles(id uuid PRIMARY KEY,status text,platform_role text,email text,display_name text);
    CREATE TABLE public.workspace_members(workspace_id uuid,user_id uuid,active boolean,created_at timestamptz DEFAULT now(),PRIMARY KEY(workspace_id,user_id));
    CREATE TABLE public.module_role_assignments(user_id uuid,module_id text,role text,enabled boolean);
    CREATE TABLE public.apsyntra_crm_platform_roles(workspace_id uuid,user_id uuid,role text);
    CREATE TABLE private.ws01_session_choices(session_id uuid,actor_id uuid,workspace_id uuid);
    CREATE TABLE private.ws01_lifecycle_flags(id boolean,selection_enabled boolean);
    INSERT INTO private.ws01_lifecycle_flags VALUES(true,true);
    CREATE FUNCTION public.is_platform_admin(p_user uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    GRANT USAGE ON SCHEMA private TO authenticated;
    ${definition(session,'private.wm_board_config_session_active')}
    ${definition(workspace,'public.current_workspace_id')}
    ${['apsyntra_crm_role_rank','apsyntra_crm_module_role_rank','apsyntra_crm_effective_role','apsyntra_crm_explicit_role','module_role_for','has_module_access'].map(n=>definition(module,'public.'+n)).join('\n')}
    ${definition(restore,'public.frt_bootstrap')}
    CREATE FUNCTION public.wm_auth_access_context() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER AS
    $$ SELECT jsonb_build_object('user_id',p.id,'workspace_id',public.current_workspace_id(p.id),'profile',to_jsonb(p)) FROM public.profiles p WHERE p.id=auth.uid() $$;
    REVOKE ALL ON FUNCTION public.wm_auth_access_context() FROM PUBLIC,anon;
    GRANT EXECUTE ON FUNCTION public.wm_auth_access_context() TO authenticated;
    -- The sign-in screen redirects to the generic Overview first, whose shell
    -- expects a signed, empty Board catalog and the two host role predicates.
    -- None grants a CRM role and the browser still rejects catalog reads on FRT routes.
    CREATE FUNCTION public.wm_list_boards(p_status text) RETURNS jsonb
    LANGUAGE sql STABLE RETURN '[]'::jsonb;
    CREATE FUNCTION public.apsyntra_role_is_bootstrap() RETURNS boolean
    LANGUAGE sql STABLE RETURN false;
    CREATE FUNCTION public.apsyntra_role_is_admin() RETURNS boolean
    LANGUAGE sql STABLE RETURN false;
    REVOKE ALL ON FUNCTION public.wm_list_boards(text), public.apsyntra_role_is_bootstrap(), public.apsyntra_role_is_admin() FROM PUBLIC,anon;
    GRANT EXECUTE ON FUNCTION public.wm_list_boards(text), public.apsyntra_role_is_bootstrap(), public.apsyntra_role_is_admin() TO authenticated;
    ${baseline.slice(baseline.indexOf('create table if not exists public.frt_comments'),baseline.indexOf('create table if not exists public.frt_audit_logs'))}
    ${baseline.slice(baseline.indexOf('insert into storage.buckets(id,name,public,file_size_limit)'))}
    REVOKE ALL ON FUNCTION public.frt_register_attachment(uuid,uuid,text,text,text,bigint,text) FROM PUBLIC,anon;
    GRANT EXECUTE ON FUNCTION public.frt_register_attachment(uuid,uuid,text,text,text,bigint,text) TO authenticated;
  `);
  await db.query(read('supabase/migration-candidates/cp-native-fund-tracker-context-01b.sql'));
  await db.query(read('supabase/migrations/20261211031820_cp_frt_reference_02g_collaboration_read.sql'));
  const actorNameMigration = readFileSync('supabase/migrations/20261230121505_cp_frt_activity_actor_names_01.sql');
  assert.ok(actorNameMigration.equals(readFileSync('supabase/migration-candidates/cp-frt-activity-actor-names-01.sql')), 'Registered migration must equal accepted candidate bytes');
  assert.equal(createHash('sha256').update(actorNameMigration).digest('hex'), '7ce4f5f6387c276ad02b1dc25d5767827c14ea9ae80b1c263f2f8ea9a4f37063');
  await db.query(actorNameMigration.toString('utf8'));
  await db.query("insert into public.profiles values($1,'active','member',$2,'Disposable Finance')",[actor,email]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true)",[ws,actor]);
  await db.query("insert into public.module_role_assignments values($1,'fund-released-tracker','FINANCE_MANAGER',true)",[actor]);
  await db.query("insert into public.frt_memberships(workspace_id,user_id,role,enabled,status,display_name) values($1,$2,'FINANCE_MANAGER',true,'active','Disposable Finance')",[ws,actor]);
  await db.query("insert into public.profiles values($1,'active','member',$2,'Disposable Requestor')",[peer,peerEmail]);
  await db.query("insert into public.workspace_members(workspace_id,user_id,active) values($1,$2,true)",[ws,peer]);
  await db.query("insert into public.module_role_assignments values($1,'fund-released-tracker','REQUESTOR',true)",[peer]);
  await db.query("insert into public.frt_memberships(workspace_id,user_id,role,enabled,status,display_name) values($1,$2,'REQUESTOR',true,'active','Disposable Requestor')",[ws,peer]);

  const requests={};
  for(const company of companies) {
    const id=randomUUID();
    requests[company]=id;
    const receipt=await db.query(`insert into public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,department,fund_source,date_needed,description,total_amount)
      select $1,workspace_id,id,$2,$3,$4,'IT','OPEX',current_date,'Disposable official stack proof',150
      from public.frt_companies where workspace_id=$5 and code=$6 returning id`,[id,company==='WASS'?peer:actor,'DV-STAGING-'+company,company+' Staging Request',ws,company]);
    assert.equal(receipt.rowCount,1);
    await db.query(`insert into public.frt_audit_logs(workspace_id,fund_request_id,user_id,action,details,created_at)
      values($1,$2,$3,'REQUEST_CREATED','{}','2026-12-30T00:00:00Z'),
            ($1,$2,$4,'COMMENT_ADDED','{}','2026-12-30T00:01:00Z')`,[ws,id,peer,actor]);

  }
  // One explicitly disposable, already released low-value Requestor record.
  // The UI must not grant eligibility; exercise the existing signed backend.
  await db.query(`update public.frt_requests set status='DONE',finance_approved_at=now()-interval '5 days',
    finance_approved_by=$2 where id=$1`,[requests.WASS,actor]);
  await db.query(`insert into public.frt_bank_executions(workspace_id,fund_request_id,executed_at,confirmation_details,recorded_by)
    values($1,$2,now()-interval '4 days','Disposable recorded transfer',$3)`,[ws,requests.WASS,actor]);
  // Install only the exact required register DDL and functions/grants from
  // the registered controls migration. Do not replay its unrelated writers.
  const registerSource=read('supabase/migrations/20261217200000_cp_frt_request_controls_02a.sql');
  assert.equal(createHash('sha256').update(registerSource).digest('hex'),
    '0417a7d400bf1ccf181271a8e48eebf3ee3da43e044e428d4a3dc54836e56c3f');
  await db.query(registerSource.slice(registerSource.indexOf('ALTER TABLE public.frt_requests ADD COLUMN'),
    registerSource.indexOf('-- Deleting a request')));
  await db.query(definition(registerSource,'private.frt_delete_block'));
  await db.query(definition(registerSource,'public.frt_register_page'));
  await db.query('REVOKE ALL ON FUNCTION private.frt_delete_block(public.frt_requests,text,uuid) FROM PUBLIC,anon,authenticated;');
  await db.query('REVOKE ALL ON FUNCTION public.frt_register_page(uuid,text,text,integer) FROM PUBLIC,anon,authenticated;');
  await db.query('GRANT EXECUTE ON FUNCTION public.frt_register_page(uuid,text,text,integer) TO authenticated;');
  // Reuse the exact registered analytics read in the disposable environment only.
  await db.query(definition(registerSource,'public.frt_opex_analytics'));
  await db.query('REVOKE ALL ON FUNCTION public.frt_opex_analytics(uuid,text,date,date) FROM PUBLIC,anon,authenticated;');
  await db.query('GRANT EXECUTE ON FUNCTION public.frt_opex_analytics(uuid,text,date,date) TO authenticated;');
  // Exact registered dependencies plus the unactivated additive candidate.
  for (const version of ['20261221090000_cp_frt_liquidation_followup_01a',
    '20261221100000_cp_frt_requestor_identity_01a','20261221150000_cp_frt_requestor_avatar_01a'])
    await db.query(read('supabase/migrations/'+version+'.sql'));
  const outstandingMigration=readFileSync('supabase/migrations/20261230182127_cp_frt_liquidation_outstanding_01.sql');
  assert.ok(outstandingMigration.equals(readFileSync('supabase/migration-candidates/cp-frt-liquidation-outstanding-01.sql')), 'Registered outstanding migration must equal accepted candidate bytes');
  assert.equal(createHash('sha256').update(outstandingMigration).digest('hex'),
    '6b530a3273215335d23201d7636a81e636617781995841162a7262eea054e2bb');
  await db.query(outstandingMigration.toString('utf8'));
  const facetMigration=readFileSync('supabase/migrations/20261231045912_cp_frt_register_facets_02b.sql');
  assert.ok(facetMigration.equals(readFileSync('supabase/migration-candidates/cp-frt-register-facets-02b.sql')), 'Registered facet migration must equal accepted candidate bytes');
  assert.equal(createHash('sha256').update(facetMigration).digest('hex'),'5c43c2d7f462d15945ba6e87e792bc785f6b8f236286ec312d797b09b914f340');
  await db.query(facetMigration.toString('utf8'));
  // CP-FRT-02B.1: replay the registered production source once in the disposable stack.
  // Registered 02B migration remains byte-identical; no production ledger is altered.
  const optimizedRegister=readFileSync('supabase/migrations/20270101125315_cp_frt_register_shared_02b1.sql');
  assert.ok(optimizedRegister.equals(readFileSync('supabase/migration-candidates/cp-frt-register-shared-02b1.sql')), 'Registered shared register must equal accepted candidate bytes');
  assert.equal(createHash('sha256').update(optimizedRegister).digest('hex'),'452c8cce298aad21acd2878fd5deb12b404861d7e19fcc3684dbfbfb355f2b08');
  await db.query(optimizedRegister.toString('utf8'));
  const optimizedGuard=(await db.query(`SELECT
    NOT has_function_privilege('anon','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
    AND NOT has_function_privilege('authenticated','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
    AND NOT has_function_privilege('service_role','private.frt_register_page_shared_02b1(uuid,text,text,integer,boolean)','EXECUTE')
    AND has_function_privilege('authenticated','public.frt_register_page(uuid,text,text,integer)','EXECUTE')
    AND has_function_privilege('authenticated','public.frt_register_page_v2(uuid,text,text,integer,uuid,text,text,text,text,date,date)','EXECUTE') AS valid`)).rows[0];
  assert.equal(optimizedGuard.valid,true,'Shared helper must never be client executable');

  const outstandingCases=[];
  for(const [label,amount,expected] of [['Partial approved','50.00',true],['Settled approved','100.00',false]]) {
    const id=randomUUID(),title='Staging outstanding '+label;
    await db.query(`INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,
      department,fund_source,date_needed,description,total_amount,created_at,finance_approved_at,finance_approved_by,status)
      SELECT $1,workspace_id,id,$2,$3,$4,'IT','OPEX',current_date,'Disposable approved outstanding proof',100,
             now()-interval '6 days',now()-interval '5 days',$5,'IN_PROGRESS'
      FROM public.frt_companies WHERE workspace_id=$6 AND code='WASS'`,[id,peer,'DV-'+id,title,actor,ws]);
    await db.query('BEGIN');
    try {
      await db.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[actor]);
      await db.query('SET LOCAL ROLE authenticated');
      // Preserve real event chronology and the identical timestamp in the
      // first evidence line; accepted by both historical and current parsers.
      await db.query(`SELECT public.frt_record_bank_execution($1,$2,jsonb_build_object('executedAt',e.stamp,
        'confirmationDetails',e.stamp||chr(10)||'Disposable recorded bank evidence'))
        FROM (SELECT to_char((now()-interval '4 days') AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp) e`,[ws,id]);
      const snapshot=(await db.query('SELECT public.frt_liquidation_snapshot($1,$2) AS receipt',[ws,id])).rows[0].receipt;
      await db.query(`SELECT public.frt_submit_liquidation_v2($1,$2,jsonb_build_object('detailVersion',1,
        'items',jsonb_build_array(jsonb_build_object('description','Disposable receipt','receiptDate',current_date::text,'amount',$3::text)),
        'attachments','[]'::jsonb,'notes','Disposable fixture','submissionKey',$4::uuid,
        'submissionMode','PARTIAL','expectedRevision',$5::text))`,[ws,id,amount,randomUUID(),snapshot.revision==null?null:String(snapshot.revision)]);
      await db.query("SELECT public.frt_request_action($1,$2,'liquidation/approve','{}')",[ws,id]);
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    outstandingCases.push({id,title,expected});
  }
  // Independent, disposable batch requests. Keep the existing inline and
  // outstanding fixtures untouched; two signed roles exercise separate pairs.
  const batchCases={desktop:[],mobile:[]};
  for (const [lane,owner] of [['desktop',actor],['mobile',peer]]) {
    for (let index=0;index<2;index++) {
      const id=randomUUID(),title='Staging batch '+lane+' '+(index+1);
      await db.query(`INSERT INTO public.frt_requests(id,workspace_id,company_id,requestor_id,voucher_no,title,
        department,fund_source,date_needed,description,total_amount,finance_approved_at,finance_approved_by,status)
        SELECT $1,workspace_id,id,$2,$3,$4,'IT','OPEX',current_date,'Disposable batch proof',150,
               now()-interval '5 days',$5,'DONE'
        FROM public.frt_companies WHERE workspace_id=$6 AND code='WASS'`,[id,owner,'DV-'+id,title,actor,ws]);
      await db.query(`INSERT INTO public.frt_bank_executions(workspace_id,fund_request_id,executed_at,confirmation_details,recorded_by)
        VALUES($1,$2,now()-interval '4 days','Disposable recorded batch transfer',$3)`,[ws,id,actor]);
      batchCases[lane].push({id,title,owner});
    }
  }
  await db.query("select pg_notify('pgrst','reload schema')");
  return { email,password,actor,peerEmail,peerPassword,peer,requests,companies,outstandingCases,batchCases };
}
