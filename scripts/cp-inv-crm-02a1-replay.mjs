// CP-INV-CRM-02A.1: certify the candidate against the exact applied baseline.
// Only GitHub-hosted, isolated Docker; never link to a remote Supabase project.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {allocateReplayPorts} from './disposable-replay-ports.mjs';

const root = process.cwd();
const project = 'cp-inv-crm-02a1-replay';
const container = 'supabase_db_' + project;
const filename = '20261206053624_cp_inv_crm_02a_inventory_foundation.sql';
const version = '20261206053624';
const certifiedSha256 = '9b1be8b5348f03137225146e44434d3f8941e40876d5ae748e3545aadebfe9bc';
const candidate = resolve('supabase/migrations',filename);
const evidence = resolve('artifacts/cp-inv-crm-02a1-certification.json');
const baselineDigest = '4db9c9898cde9a85cc761293409f6ae31f2a09223a1513fa08a890df82370c43';
const cli = ['--yes','supabase@2.121.0'];
const ledgerQuery = "select string_agg(version, ',' order by version) from supabase_migrations.schema_migrations where version ~ '^[0-9]{14}$'";
const psqlArgs = ['exec','-i',container,'psql','-X','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose','-Atq'];
const report = {checkpoint:'CP-INV-CRM-02A.1', status:'FAIL', revision:process.env.GITHUB_SHA || null, steps:[]};

function run(cmd, args, {input, env=process.env, capture=false}={}) {
  const result=spawnSync(cmd,args,{cwd:root,env,input,encoding:'utf8',maxBuffer:64*1024*1024,stdio:capture?['pipe','pipe','pipe']:'inherit'});
  if(result.error) throw result.error;
  if(result.status!==0) throw new Error(cmd+' exited '+result.status+'\n'+(result.stderr||''));
  return capture ? result.stdout.trim() : undefined;
}
function sql(query) { return run('docker',psqlArgs,{input:query,capture:true}); }
function sha(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function identityMap(records) {
  const map=new Map();
  for(const row of records) {
    const key=JSON.stringify([row.category,row.schema,row.object_name]);
    assert(!map.has(key),'Duplicate catalog identity: '+key);
    map.set(key,row);
  }
  return map;
}
function signedClaims(session) {
  return JSON.stringify({sub:'20000000-0000-4000-8000-000000000001',role:'authenticated',session_id:'20000000-0000-4000-8000-0000000000'+session});
}
function signedTransaction(session, statement) {
  return "BEGIN;\nSET LOCAL ROLE authenticated;\nSELECT set_config('request.jwt.claims','"+signedClaims(session)+"',true);\n"+statement+"\nCOMMIT;\n";
}
function race(session,name) {
  const record = {company_code:'WASS',sku:'QA-002',name,category_id:'20000000-0000-4000-8000-000000000022',unit_id:'20000000-0000-4000-8000-000000000023',supplier_id:'20000000-0000-4000-8000-000000000024',default_location_id:'20000000-0000-4000-8000-000000000034',minimum_quantity:2.5,unit_cost:17.25,selling_price:21.5};
  const query=signedTransaction(session,"SELECT public.inventory_save_item_v1('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000102',1,'"+JSON.stringify(record)+"'::jsonb);\nSELECT pg_sleep(2);");
  return new Promise((resolve,reject)=>{
    const proc=spawn('docker',psqlArgs,{stdio:['pipe','pipe','pipe']});
    let stderr='';
    proc.stdout.resume();
    proc.stderr.on('data',data=>{stderr+=data;});
    proc.on('error',reject);
    proc.stdin.on('error',reject);
    proc.on('close',code=>resolve({code,stale:stderr.includes('PT409'),diagnostic:code!==0?stderr.slice(0,3000):undefined}));
    proc.stdin.end(query);
  });
}

// The workflow runs on a fresh GitHub-hosted runner, not a developer device.
// Refuse to reuse or clean up any existing replay stack.
assert.equal(process.env.GITHUB_ACTIONS,'true','This certification must run in GitHub Actions');
assert.equal(run('docker',['ps','-a','--filter','name=^/'+container+'$','--format','{{.Names}}'],{capture:true}),'','Existing replay container found');
const isolated=mkdtempSync(join(tmpdir(),'cp-inv-02a1-'));
let workdir;
try {
  const ports=await allocateReplayPorts();
  console.log('Allocated isolated Inventory replay ports: '+JSON.stringify(ports));
  run('node',['scripts/run-stage-g-m45-migration-replay.mjs'],{env:{...process.env,TMPDIR:isolated,CP_INV_CRM_02A1_REPLAY:'1',CP_TT_OT_CUMULATIVE_REPLAY:'1',CP_TT_CRM_02A8_KEEP_STACK:'1',CP_INV_CRM_REPLAY_PORTS:JSON.stringify(ports)}});
  const dirs=readdirSync(isolated,{withFileTypes:true}).filter(x=>x.isDirectory()&&x.name.startsWith('cp-tt-crm-02a8-'));
  assert.equal(dirs.length,1,'Expected exactly one replay workdir');
  workdir=join(isolated,dirs[0].name);
  const prior=JSON.parse(readFileSync('artifacts/cp-tt-crm-02a8-replay-result.json','utf8'));
  assert.equal(prior.status,'PASS','Previous exact-baseline replay must pass');
  assert.equal(prior.runtime?.project_id,project,'Replay must use the dedicated Inventory stack');
  const bindings=JSON.parse(run('docker',['inspect','--format','{{json .HostConfig.PortBindings}}',container],{capture:true}));
  assert(Object.values(bindings).flat().some(binding=>binding.HostPort===String(ports.db)),'Inventory database must bind its dedicated port');
  report.runtime={project_id:project,database_port:ports.db,ports};
  assert.equal(prior.cumulative_candidate?.status,'PASS');
  assert.equal(prior.cumulative_candidate?.expected_post_migration_identity_sha256,baselineDigest);
  assert.equal(prior.cumulative_candidate?.expected_post_migration_object_count,6227);

  const identitySql=readFileSync('supabase/tests/m45-replay/schema-object-identities.sql','utf8').trim().replace(/;$/,'');
  const baseline=JSON.parse(sql(identitySql+';'));
  const actualDigest=sql("select encode(sha256(convert_to(object_identities::text,'UTF8')),'hex') from ("+identitySql+") as catalog;");
  assert.equal(actualDigest,baselineDigest);
  assert.equal(baseline.object_count,6227);
  console.log('Inventory isolated replay verified: '+project+' on database port '+ports.db);
  assert.equal(sql("select count(*) from pg_namespace where nspname='inventory';"),'0');
  const beforeLedger=sql(ledgerQuery+';');
  report.steps.push({name:'Exact production catalog replay',status:'PASS',object_count:6227,identity_sha256:actualDigest});

  // Reapply the exact CLI-generated, previously certified migration; never mint
  // another version after registration. The historical replay explicitly excludes it.
  const migrationDir=join(workdir,'supabase','migrations');
  assert(version>beforeLedger.split(',').at(-1),'Candidate must follow the complete applied replay');
  const generated=join(migrationDir,filename);
  assert(!readdirSync(migrationDir).includes(filename),'Candidate was already in the baseline');
  const source=readFileSync(candidate);
  assert.equal(source.length,18328);
  assert.equal(sha(source),certifiedSha256,'Registered migration differs from the certified artifact');
  copyFileSync(candidate,generated);
  mkdirSync('artifacts',{recursive:true});
  copyFileSync(generated,join('artifacts',filename));
  report.candidate={filename,version,sha256:certifiedSha256,bytes:source.length,registered_in_production:false};
  run('npx',[...cli,'--workdir',workdir,'migration','up','--local']);
  assert.equal(sql(ledgerQuery+';'),beforeLedger+','+version,'Exactly one candidate migration must be applied');
  report.steps.push({name:'Exact registered migration and isolated replay',status:'PASS'});

  // Preserve the existing fingerprint definition and explicitly extend its
  // schema scope for Inventory only. No existing object may disappear/change.
  const expanded=identitySql.replace("WHERE nspname='intracom'","WHERE nspname IN ('intracom','inventory')");
  assert.notEqual(expanded,identitySql,'Expected catalog scope anchor missing');
  const after=JSON.parse(sql(expanded+';'));
  // Capture the complete post-Inventory identity digest before any test fixture writes.
  const postDigest=sql("select encode(sha256(convert_to(object_identities::text,'UTF8')),'hex') from ("+expanded+") as catalog;");
  assert.match(postDigest,/^[0-9a-f]{64}$/);
  assert.equal(after.object_count,6376,'Unexpected post-Inventory catalog size');
  report.post_inventory_catalog={object_count:after.object_count,identity_sha256:postDigest,scope:after.schemas,source:filename,source_sha256:certifiedSha256};
  console.log('Expected post-Inventory catalog: '+after.object_count+' identities; SHA-256 '+postDigest);
  const beforeMap=identityMap(baseline.objects), afterMap=identityMap(after.objects);
  for(const [key,row] of beforeMap) assert.equal(afterMap.get(key)?.definition_md5,row.definition_md5,'Existing catalog object changed: '+key);
  const added=[...afterMap].filter(([key])=>!beforeMap.has(key)).map(([,row])=>row);
  const allowed=['inventory_snapshot_v1','inventory_save_reference_v1','inventory_save_item_v1','inventory_archive_item_v1'];
  const publicAdded=added.filter(row=>row.schema==='public');
  assert.equal(publicAdded.length,4);
  for(const row of publicAdded) assert(row.category==='routine'&&allowed.some(name=>row.object_name.startsWith(name+'(')),'Unexpected public addition: '+row.object_name);
  assert(added.every(row=>row.schema==='inventory'||row.schema==='public'),'Unexpected catalog addition');
  assert(added.some(row=>row.schema==='inventory'&&row.category==='schema'),'Inventory schema missing');
  report.steps.push({name:'Additive catalog delta',status:'PASS',unchanged_objects:beforeMap.size,new_objects:added.length,public_rpc_count:publicAdded.length});

  // Generate exactly one CLI-named transaction migration in the dedicated
  // disposable stack. Certify its bytes and full catalog before fixture writes.
  assert.equal(postDigest,'ff5c68d0bc1884b4a5e0372db25a167800530765225479da59086458b46f918c');
  const transactionParts=['stock-movements','documents','metrics','batches','overview'].map(name=>{
    const part=readFileSync('sql/candidates/cp-inv-crm-03a-'+name+'.sql','utf8');
    assert.equal((part.match(/^BEGIN;$/gm)||[]).length,1,'Expected one candidate transaction');
    assert.equal((part.match(/^COMMIT;$/gm)||[]).length,1,'Expected one candidate commit');
    assert(!/ AS \$$/m.test(part)&&!/^\$;$/m.test(part),'Invalid function delimiter');
    return part.replace(/^BEGIN;\n/m,'').replace(/^COMMIT;\s*$/m,'').trimEnd();
  });
  const transactionSource=Buffer.from('-- CP-INV-CRM-03A: certified native transaction engine.\nBEGIN;\n'+transactionParts.join('\n\n')+"\nNOTIFY pgrst,'reload schema';\nCOMMIT;\n");
  const transactionName='cp_inv_crm_03a_transaction_engine';
  const registered=readdirSync(resolve('supabase/migrations')).filter(name=>name.endsWith('_'+transactionName+'.sql'));
  assert.equal(registered.length,1,'Expected exactly one registered transaction migration');
  let transactionFile;
  if(registered.length){
    transactionFile=registered[0];
    assert.deepEqual(readFileSync(resolve('supabase/migrations',transactionFile)),transactionSource,'Registered transaction candidate differs from generated bytes');
    copyFileSync(resolve('supabase/migrations',transactionFile),join(migrationDir,transactionFile));
  }

  const transactionVersion=transactionFile.split('_')[0];
  assert.match(transactionVersion,/^\d{14}$/);assert(transactionVersion>version);
  copyFileSync(join(migrationDir,transactionFile),join('artifacts',transactionFile));
  const transactionHash=sha(transactionSource);
  assert.equal(transactionFile,'20261206095414_cp_inv_crm_03a_transaction_engine.sql','Transaction migration version changed');
  assert.equal(transactionSource.length,58367,'Transaction migration byte count changed');
  assert.equal(transactionHash,'d0afc6d08b4e05a9868132ee7f4b11763082c65db8372dc659e58aa9f264b4cd','Transaction migration source changed');
  report.transaction_candidate={filename:transactionFile,version:transactionVersion,sha256:transactionHash,bytes:transactionSource.length,registered_in_repository:registered.length===1,registered_in_production:false};
  run('npx',[...cli,'--workdir',workdir,'migration','up','--local']);
  assert.equal(sql(ledgerQuery+';'),beforeLedger+','+version+','+transactionVersion,'Exactly one transaction migration must follow the foundation');
  const transactionCatalog=JSON.parse(sql(expanded+';'));
  const transactionDigest=sql("select encode(sha256(convert_to(object_identities::text,'UTF8')),'hex') from ("+expanded+") as catalog;");
  assert.equal(transactionCatalog.object_count,6555,'Unexpected transaction catalog size');
  assert.equal(transactionDigest,'e515b54658e697dac71c9590dd22fc9fd35f3b1098220a3ba85ad4cc5c1ff69a','Transaction catalog fingerprint mismatch');
  const transactionMap=identityMap(transactionCatalog.objects);
  for(const [key,row] of afterMap)assert.equal(transactionMap.get(key)?.definition_md5,row.definition_md5,'Existing foundation object changed: '+key);
  const transactionAdded=[...transactionMap].filter(([key])=>!afterMap.has(key)).map(([,row])=>row);
  const transactionPublic=['inventory_post_movement_v1','inventory_stock_detail_v1','inventory_transfer_command_v1','inventory_requisition_command_v1','inventory_documents_v1','inventory_metrics_v1','inventory_batch_command_v1','inventory_batches_v1','inventory_stock_overview_v1'];
  assert.equal(transactionAdded.filter(row=>row.schema==='public').length,transactionPublic.length);
  assert(transactionAdded.every(row=>row.schema==='inventory'||(row.schema==='public'&&row.category==='routine'&&transactionPublic.some(name=>row.object_name.startsWith(name+'(')))),'Unexpected transaction catalog addition');
  report.post_transaction_catalog={object_count:transactionCatalog.object_count,identity_sha256:transactionDigest,scope:transactionCatalog.schemas,
    source:transactionFile,source_sha256:transactionHash,unchanged_objects:afterMap.size,new_objects:transactionAdded.length,public_rpc_count:transactionPublic.length};
  report.steps.push({name:'Exact CLI-generated transaction migration, ledger and additive catalog certification',status:'PASS'});
  console.log('Expected post-transaction catalog: '+transactionCatalog.object_count+' identities; SHA-256 '+transactionDigest);
  const acceptance=sql(readFileSync('supabase/tests/inventory-02a1/master-data-acceptance.sql','utf8'));
  assert(acceptance.includes('CP_INV_02A1_MASTER_DATA_SQL_PASS'),'Master data acceptance marker missing');
  report.steps.push({name:'Signed master data, references, validation, archival and pagination',status:'PASS'});
  const outcomes=await Promise.all([race('11','Concurrent A'),race('12','Concurrent B')]);
  assert.equal(outcomes.filter(x=>x.code===0).length,1,JSON.stringify(outcomes));
  assert.equal(outcomes.filter(x=>x.code!==0&&x.stale).length,1,JSON.stringify(outcomes));
  const readback=sql(signedTransaction('12',"SELECT public.inventory_snapshot_v1('00000000-0000-4000-8000-000000000001','WASS');"));
  const snapshot=JSON.parse(readback.split('\n').at(-1));
  assert.equal(snapshot.activeItemCount,1);
  assert.equal(snapshot.items.length,1);
  assert.equal(snapshot.items[0].version,2);
  assert(['Concurrent A','Concurrent B'].includes(snapshot.items[0].name));
  // All transaction tests run against the exact combined migration above.
  const stockAcceptance=sql(readFileSync('supabase/tests/inventory-03a/stock-movement-acceptance.sql','utf8'));
  assert(stockAcceptance.includes('CP_INV_03A_MOVEMENT_SQL_PASS'));
  const movementRace=(session,command)=>new Promise((resolve,reject)=>{
    const proc=spawn('docker',psqlArgs,{stdio:['pipe','pipe','pipe']});
    let stderr='';
    proc.stdout.resume();
    proc.stderr.on('data',data=>{stderr+=data;});
    proc.on('error',reject);
    proc.stdin.on('error',reject);
    proc.on('close',code=>resolve({code,conflict:stderr.includes('PT409'),diagnostic:code!==0?stderr.slice(0,3000):undefined}));
    proc.stdin.end(signedTransaction(session,
      "SELECT public.inventory_post_movement_v1('00000000-0000-4000-8000-000000000001','"+command+"','WASS','20000000-0000-4000-8000-000000000102','20000000-0000-4000-8000-000000000034','issue',-7,'Concurrent issue'); SELECT pg_sleep(1);"));
  });
  const commands=['30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000005'];
  const stockRace=await Promise.all([movementRace('11',commands[0]),movementRace('12',commands[1])]);
  assert.equal(stockRace.filter(x=>x.code===0).length,1,JSON.stringify(stockRace));
  assert.equal(stockRace.filter(x=>x.code!==0&&x.conflict).length,1,JSON.stringify(stockRace));
  assert.equal(sql("SELECT sum(on_hand)::text FROM inventory.stock_balances;"),'3.000');
  assert.equal(sql("SELECT count(*) FROM inventory.stock_movements;"),'4');
  assert.equal(sql("SELECT count(*) FROM inventory.transaction_commands;"),'4');
  const winningCommand=commands[stockRace.findIndex(x=>x.code===0)];
  const retryRace=await Promise.all([movementRace('11',winningCommand),movementRace('12',winningCommand)]);
  assert(retryRace.every(x=>x.code===0),JSON.stringify(retryRace));
  assert.equal(sql("SELECT count(*) FROM inventory.stock_movements;"),'4');
  assert.equal(sql("SELECT sum(delta)::text FROM inventory.stock_movements;"),'3.000');
  report.steps.push({name:'CP-INV-CRM-03A signed movement, precision, idempotency, concurrency and ledger reconciliation',status:'PASS'});
  const documentAcceptance=sql(readFileSync('supabase/tests/inventory-03a/document-acceptance.sql','utf8'));
  assert(documentAcceptance.includes('CP_INV_03A_DOCUMENT_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-03A signed transfer and requisition lifecycle, reservations, partial fulfillment and reconciliation',status:'PASS'});
  const metricsAcceptance=sql(readFileSync('supabase/tests/inventory-03a/metrics-acceptance.sql','utf8'));
  assert(metricsAcceptance.includes('CP_INV_03A_METRICS_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-03A signed company-scoped stock metrics and recent movements',status:'PASS'});
  const batchAcceptance=sql(readFileSync('supabase/tests/inventory-03a/batch-acceptance.sql','utf8'));
  assert(batchAcceptance.includes('CP_INV_03A_BATCH_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-03A multi-line atomic document lifecycle and rollback',status:'PASS'});
  const overviewAcceptance=sql(readFileSync('supabase/tests/inventory-03a/overview-acceptance.sql','utf8'));
  assert(overviewAcceptance.includes('CP_INV_03A_OVERVIEW_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-03A per-item stock overview and in-transit reconciliation',status:'PASS'});
  // Apply only the exact registered CLI-named purchasing artifact.
  const purchaseFile='20261206120037_cp_inv_crm_04a_purchasing.sql';
  const purchaseVersion=purchaseFile.split('_')[0];
  const purchaseSource=readFileSync(resolve('supabase/migrations',purchaseFile));
  assert.deepEqual(purchaseSource,readFileSync('sql/candidates/cp-inv-crm-04a-purchasing.sql'),'Registered purchase SQL differs from certified candidate');
  assert.equal(purchaseSource.length,35313);
  assert.equal(sha(purchaseSource),'024c60c292be38aef9c7728716e0996cd6675363dfdc33d3c46f7b60d2e5258c');
  assert(purchaseVersion>transactionVersion);
  const prePurchaseLedger=sql(ledgerQuery+';');
  assert(!prePurchaseLedger.split(',').includes(purchaseVersion),'Purchase migration already applied');
  copyFileSync(resolve('supabase/migrations',purchaseFile),join(migrationDir,purchaseFile));
  copyFileSync(join(migrationDir,purchaseFile),join('artifacts',purchaseFile));
  run('npx',[...cli,'--workdir',workdir,'migration','up','--local']);
  assert.equal(sql(ledgerQuery+';'),prePurchaseLedger+','+purchaseVersion,'Exactly one purchase migration must follow the transaction engine');
  report.purchase_candidate={filename:purchaseFile,version:purchaseVersion,sha256:sha(purchaseSource),bytes:purchaseSource.length,registered_in_repository:true,registered_in_production:false};
  report.steps.push({name:'CP-INV-CRM-04A exact registered purchasing migration and ledger replay',status:'PASS'});
  const purchaseCatalog=JSON.parse(sql(expanded+';'));
  const purchaseDigest=sql("select encode(sha256(convert_to(object_identities::text,'UTF8')),'hex') from ("+expanded+") as catalog;");
  assert.equal(purchaseCatalog.object_count,6651,'Unexpected purchasing catalog size');
  assert.equal(purchaseDigest,'e983b9c6fff281f159357dbb8eefe265172e7bfde3849aa4c6d790161a53a0ef','Registered purchasing catalog differs from certified candidate');
  const purchaseMap=identityMap(purchaseCatalog.objects);
  for(const [key,row] of transactionMap)assert.equal(purchaseMap.get(key)?.definition_md5,row.definition_md5,'Certified transaction catalog object changed: '+key);
  const purchaseAdded=[...purchaseMap].filter(([key])=>!transactionMap.has(key)).map(([,row])=>row);
  const purchasePublic=['inventory_purchase_command_v1','inventory_purchases_v1','inventory_item_labels_v1','inventory_purchase_sources_v1','inventory_purchase_history_v1','inventory_purchase_metrics_v1','inventory_purchase_context_v1'];
  assert.equal(purchaseAdded.filter(row=>row.schema==='public').length,purchasePublic.length);
  assert(purchaseAdded.every(row=>row.schema==='inventory'||(row.schema==='public'&&row.category==='routine'&&purchasePublic.some(name=>row.object_name.startsWith(name+'(')))),'Unexpected purchasing catalog additions');
  report.post_purchase_catalog={object_count:purchaseCatalog.object_count,identity_sha256:purchaseDigest,scope:purchaseCatalog.schemas,
    unchanged_objects:transactionMap.size,new_objects:purchaseAdded.length,public_rpc_count:purchasePublic.length,
    candidate_sha256:sha(readFileSync('sql/candidates/cp-inv-crm-04a-purchasing.sql'))};
  report.steps.push({name:'CP-INV-CRM-04A additive catalog preserving all 6555 transaction identities',status:'PASS'});
  const purchasingAcceptance=sql(readFileSync('supabase/tests/inventory-04a/purchase-acceptance.sql','utf8'));
  assert(purchasingAcceptance.includes('CP_INV_04A_PURCHASE_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-04A purchase lifecycle, atomic receipt and ledger reconciliation',status:'PASS'});
  const sourceAcceptance=sql(readFileSync('supabase/tests/inventory-04a/source-acceptance.sql','utf8'));
  assert(sourceAcceptance.includes('CP_INV_04A_SOURCE_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-04A existing supplier source permission, approval, uniqueness and visibility',status:'PASS'});
  // Independent signed sessions compete for the same purchase version and remaining quantity.
  const purchaseWorkspace='00000000-0000-4000-8000-000000000001';
  const racePurchaseId='52000000-0000-4000-8000-000000000001';
  const purchaseFixture={company_code:'WASS',supplier_id:'20000000-0000-4000-8000-000000000024',
    order_number:'QA-PURCHASE-RACE',currency:'PHP',order_date:'2026-12-06',expected_date:'2026-12-10',
    lines:[{item_id:'20000000-0000-4000-8000-000000000102',location_id:'20000000-0000-4000-8000-000000000034',quantity:'2.000',unit_price:'10.0000'}]};
  sql(signedTransaction('11',"SELECT public.inventory_purchase_command_v1('"+purchaseWorkspace+"',gen_random_uuid(),'"+racePurchaseId+"','create',NULL,'"+JSON.stringify(purchaseFixture)+"');"+
    "SELECT public.inventory_purchase_command_v1('"+purchaseWorkspace+"',gen_random_uuid(),'"+racePurchaseId+"','submit',1);"+
    "SELECT public.inventory_purchase_command_v1('"+purchaseWorkspace+"',gen_random_uuid(),'"+racePurchaseId+"','confirm',2);"));
  const raceLine=sql("SELECT id FROM inventory.purchase_lines WHERE workspace_id='"+purchaseWorkspace+"' AND order_id='"+racePurchaseId+"';");
  const purchaseBefore=sql("SELECT on_hand::text FROM inventory.stock_balances WHERE workspace_id='"+purchaseWorkspace+"' AND item_id='"+purchaseFixture.lines[0].item_id+"' AND location_id='"+purchaseFixture.lines[0].location_id+"';");
  const receiptRace=(session,command,reference)=>new Promise((resolve,reject)=>{
    const proc=spawn('docker',psqlArgs,{stdio:['pipe','pipe','pipe']});let stderr='';
    proc.stdout.resume();proc.stderr.on('data',data=>{stderr+=data;});proc.on('error',reject);proc.stdin.on('error',reject);
    proc.on('close',code=>resolve({code,conflict:stderr.includes('PT409'),diagnostic:code!==0?stderr.slice(0,3000):undefined}));
    const payload={delivery_reference:reference,lines:[{line_id:raceLine,quantity:'2.000'}]};
    proc.stdin.end(signedTransaction(session,"SELECT public.inventory_purchase_command_v1('"+purchaseWorkspace+"','"+command+"','"+racePurchaseId+"','receive',3,'"+JSON.stringify(payload)+"'); SELECT pg_sleep(1);"));
  });
  const receiptCommands=['52000000-0000-4000-8000-000000000002','52000000-0000-4000-8000-000000000003'];
  const receiptOutcomes=await Promise.all([receiptRace('11',receiptCommands[0],'QA-RACE-A'),receiptRace('12',receiptCommands[1],'QA-RACE-B')]);
  assert.equal(receiptOutcomes.filter(x=>x.code===0).length,1,JSON.stringify(receiptOutcomes));
  assert.equal(receiptOutcomes.filter(x=>x.code!==0&&x.conflict).length,1,JSON.stringify(receiptOutcomes));
  const winner=receiptOutcomes.findIndex(x=>x.code===0);
  const retryOutcomes=await Promise.all([receiptRace('11',receiptCommands[winner],winner===0?'QA-RACE-A':'QA-RACE-B'),receiptRace('12',receiptCommands[winner],winner===0?'QA-RACE-A':'QA-RACE-B')]);
  assert(retryOutcomes.every(x=>x.code===0),JSON.stringify(retryOutcomes));
  assert.equal(sql("SELECT count(*) FROM inventory.purchase_receipts WHERE order_id='"+racePurchaseId+"';"),'1');
  assert.equal(sql("SELECT count(*) FROM inventory.stock_movements WHERE reference='"+racePurchaseId+"';"),'1');
  assert.equal(sql("SELECT status FROM inventory.purchase_orders WHERE id='"+racePurchaseId+"';"),'received');
  assert.equal(sql("SELECT received::text FROM inventory.purchase_lines WHERE order_id='"+racePurchaseId+"';"),'2.000');
  assert.equal(sql("SELECT (on_hand-"+purchaseBefore+"::numeric)::text FROM inventory.stock_balances WHERE workspace_id='"+purchaseWorkspace+"' AND item_id='"+purchaseFixture.lines[0].item_id+"' AND location_id='"+purchaseFixture.lines[0].location_id+"';"),'2.000');
  report.steps.push({name:'CP-INV-CRM-04A concurrent receipt compare-and-swap and original-command replay',status:'PASS'});
  // Read-only 05A reports; preserve every certified purchasing identity.
  sql(readFileSync('sql/candidates/cp-inv-crm-05a-reports.sql','utf8'));
  const reportCatalog=JSON.parse(sql(expanded+';'));
  const reportMap=identityMap(reportCatalog.objects);
  for(const [key,row] of purchaseMap)assert.equal(reportMap.get(key)?.definition_md5,row.definition_md5,'Certified purchasing identity changed: '+key);
  const reportAdded=[...reportMap].filter(([key])=>!purchaseMap.has(key)).map(([,row])=>row);
  assert(reportAdded.length>0&&reportAdded.every(row=>row.schema==='inventory'||(row.schema==='public'&&row.category==='routine'&&['inventory_report_v1(','inventory_operational_summary_v1(','inventory_stocktake_command_v1(','inventory_replenishment_policy_v1(','inventory_set_replenishment_policy_v1(','inventory_identifier_lookup_v1('].some(name=>row.object_name.startsWith(name)))),'Unexpected report catalog changes');
  const reportAcceptance=sql(readFileSync('supabase/tests/inventory-05a/report-acceptance.sql','utf8'));
  assert(reportAcceptance.includes('CP_INV_05A_REPORT_SQL_PASS'));
  assert(reportAcceptance.includes('CP_INV_05A_IDENTIFIER_SQL_PASS'));
  assert(reportAcceptance.includes('CP_INV_05A_RECEIPT_COST_SNAPSHOT_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-05A immutable receipt-time purchase currency cost snapshot and signed barcode/QR/SKU lookup',status:'PASS'});
  report.steps.push({name:'CP-INV-CRM-05A signed operational reports, scope, pagination and historical quantity',status:'PASS'});
  const stocktakeAcceptance=sql(readFileSync('supabase/tests/inventory-05a/stocktake-acceptance.sql','utf8'));
  assert(stocktakeAcceptance.includes('CP_INV_05A_STOCKTAKE_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-05A physical count, zero variance, stale rejection and audit reconciliation',status:'PASS'});
  const replenishmentAcceptance=sql(readFileSync('supabase/tests/inventory-05a/replenishment-acceptance.sql','utf8'));
  assert(replenishmentAcceptance.includes('CP_INV_05A_REPLENISHMENT_SQL_PASS'));
  report.steps.push({name:'CP-INV-CRM-05A optional replenishment thresholds, versioned persistence and projected recommendation',status:'PASS'});
  // Actual committed readback from another connection, followed by revocation.
  sql("DELETE FROM auth.sessions WHERE id='20000000-0000-4000-8000-000000000012';");
  const denial=spawnSync('docker',psqlArgs,{input:signedTransaction('12',"SELECT public.inventory_snapshot_v1('00000000-0000-4000-8000-000000000001');"),encoding:'utf8'});
  assert.notEqual(denial.status,0);
  assert((denial.stderr||'').includes('42501'),'Revoked session did not return expected denial');
  report.steps.push({name:'Concurrent compare-and-swap, committed cross-connection readback, revocation',status:'PASS'});
  report.status='PASS';
  console.log('CP_INV_02A1_EXACT_BASELINE_AND_CANDIDATE_PASS');
} catch(error) {
  report.error=String(error.message||error);
  throw error;
} finally {
  mkdirSync('artifacts',{recursive:true});
  if(!workdir) {
    const dirs=readdirSync(isolated,{withFileTypes:true}).filter(x=>x.isDirectory()&&x.name.startsWith('cp-tt-crm-02a8-'));
    if(dirs.length===1) workdir=join(isolated,dirs[0].name);
  }
  if(workdir) {
    try { run('npx',[...cli,'--workdir',workdir,'stop','--project-id',project,'--no-backup']); }
    catch(error) { report.cleanup_error=String(error.message||error); report.status='FAIL'; process.exitCode=1; }
  }
  writeFileSync(evidence,JSON.stringify(report,null,2)+'\n');
  rmSync(isolated,{recursive:true,force:true});
}
