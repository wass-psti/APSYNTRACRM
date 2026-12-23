import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequestLifecycleClient,filterMyRequests,requestLifecycleCapabilities,validateMaterialRequestAttachment,shouldRemoveUnregisteredAttachment} from '../apps/MaterialSourcing/request-lifecycle-ui.js';
import {projectMaterialSourcingFeatures} from '../apps/MaterialSourcing/feature-capabilities.js';
const workspaceId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const userId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const request={id:'mrh-12345678-1234-4234-8234-123456789012',creator:{id:userId,name:'Requestor'},approvalStatus:'⏳ Pending',version:7};
const roleGrants={ADMIN:['view','create','edit','approve','reject','release','comment','attach','admin'],REQUESTOR:['view','create','edit','comment','attach'],APPROVER:['view','approve','reject','comment','attach'],WAREHOUSE:['view','release','comment','attach'],VIEWER:['view']};
const projection=role=>projectMaterialSourcingFeatures({role,capabilities:roleGrants[role],boardView:true,boardEdit:role==='ADMIN'});
test('five existing roles map to the approved request lifecycle capabilities',()=>{
 const expected={
  ADMIN:['canView','canCreate','canEdit','canApprove','canReject','canRelease','canComment','canAttach'],
  REQUESTOR:['canView','canCreate','canEdit','canComment','canAttach'],
  APPROVER:['canView','canApprove','canReject','canComment','canAttach'],
  WAREHOUSE:['canView','canRelease','canComment','canAttach'],
  VIEWER:['canView']
 };
 for(const [role,enabled] of Object.entries(expected)){
  const capabilities=requestLifecycleCapabilities(role,projection(role));
  for(const key of Object.keys(capabilities))assert.equal(capabilities[key],enabled.includes(key),role+' '+key);
 }
 assert.equal(requestLifecycleCapabilities('UNKNOWN').canView,false);
});
test('My Requests filters by the authenticated creator identity',()=>{
 const rows=[request,{...request,id:'mrh-22345678-1234-4234-8234-123456789012',creator:{id:otherId}}];
 assert.deepEqual(filterMyRequests(rows,userId),[request]);
});
test('list and detail use existing request lifecycle RPCs and workspace scope',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return name.endsWith('list_requests')?{items:[request],cursor:null}:{...request};}};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 const page=await client.list({view:'mine'});
 assert.equal(page.items.length,1);
 await client.get(request.id);
 assert.equal(calls[0][0],'material_request_hub_list_requests');
 assert.deepEqual(calls[0][1].p_workspace_id,workspaceId);
 assert.equal(calls[1][0],'material_request_hub_get_request');
});
test('request creation and editing call existing RPCs with expected version',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return request;}};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 await client.create({name:'New request',requestedQty:'3',remarks:'Test'});
 await client.update(request,{name:'Updated request',requestedQty:'4'});
 assert.equal(calls[0][0],'material_request_hub_create_request');
 assert.equal(calls[1][0],'material_request_hub_update_request');
 assert.equal(calls[1][1].p_expected_version,7);
});
test('approval, rejection and release preserve expected-version handling',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return request;}};
 const approver=createRequestLifecycleClient({api,workspaceId,userId,role:'APPROVER',capabilities:projection('APPROVER')});
 await approver.approve(request);await approver.reject(request,'Incomplete specification');
 assert.equal(calls[0][1].p_expected_version,7);
 assert.equal(calls[1][1].p_expected_version,7);
 const approved={...request,approvalStatus:'Approved'};
 const warehouse=createRequestLifecycleClient({api,workspaceId,userId,role:'WAREHOUSE',capabilities:projection('WAREHOUSE')});
 await warehouse.release(approved);
 assert.equal(calls[2][0],'material_request_hub_release_request');
 assert.equal(calls[2][1].p_expected_version,7);
});
test('stale or invalid requests are not silently mutated',async()=>{
 let calls=0;const api={rpc:async()=>{calls++;return request;}};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 await assert.rejects(client.update({...request,version:null},{name:'Changed'}),/version is unavailable/);
 const approver=createRequestLifecycleClient({api,workspaceId,userId,role:'APPROVER',capabilities:projection('APPROVER')});
 await assert.rejects(approver.reject(request,'  '),/rejection reason is required/);
 await assert.rejects(client.release(request),/not available for this role/);
 assert.equal(calls,0);
});
test('comments and attachment registration use existing RPC contracts',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return {};}};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 await client.comment(request,'Please review.');
 await client.registerAttachment(request,{storagePath:workspaceId+'/'+request.id+'/file.pdf',name:'file.pdf',mimeType:'application/pdf',sizeBytes:100});
 assert.equal(calls[0][0],'material_request_hub_add_update');
 assert.equal(calls[1][0],'material_request_hub_register_attachment');
});

test('unified feature projection controls request actions rather than a second role map',()=>{
 const projected={canViewMaterials:true,canCreateRequests:false,canEditRequests:false,canApproveRequests:false,canRejectRequests:false,canReleaseRequests:false,canComment:false,canAttach:false};
 const capabilities=requestLifecycleCapabilities('ADMIN',projected);
 assert.equal(capabilities.canView,true);
 assert.equal(capabilities.canCreate,false);
 assert.equal(capabilities.canApprove,false);
 assert.equal(capabilities.canAttach,false);
});
test('queue reads use the existing release and request groups',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return {items:[],cursor:null};}};
 const warehouse=createRequestLifecycleClient({api,workspaceId,userId,role:'WAREHOUSE',capabilities:projection('WAREHOUSE')});
 const approver=createRequestLifecycleClient({api,workspaceId,userId,role:'APPROVER',capabilities:projection('APPROVER')});
 await warehouse.list({view:'queue'});await approver.list({view:'queue'});
 assert.equal(calls[0][1].p_where.group.release_queue,true);
 assert.equal(calls[1][1].p_where.group.request_queue,true);
});

test('native lifecycle mount binds navigation, click, and form interactions',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../apps/MaterialSourcing/request-lifecycle-ui.js',import.meta.url),'utf8');
 assert.match(source,/host\.addEventListener\('click'/);
 assert.match(source,/host\.addEventListener\('submit'/);
 assert.match(source,/data-ms-request-view/);
 assert.match(source,/data-ms-request-action/);
 assert.match(source,/data-ms-attachment-form/);
});

test('administrator editing retains the existing all-state override while requestors remain state-limited',async()=>{
 const calls=[];const api={rpc:async(name,args)=>{calls.push([name,args]);return request;}};
 const terminal={...request,approvalStatus:'Approved',releasedDate:'2026-12-02T00:00:00Z'};
 const admin=createRequestLifecycleClient({api,workspaceId,userId,role:'ADMIN',capabilities:projection('ADMIN')});
 await admin.update(terminal,{name:'Administrator correction'});
 assert.equal(calls[0][0],'material_request_hub_update_request');
 assert.equal(calls[0][1].p_expected_version,7);
 const requestor=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 await assert.rejects(requestor.update(terminal,{name:'Requestor correction'}),/no longer editable/);
});

test('request lifecycle module contains no model training or parameter-update execution path',async()=>{
 const {readFileSync}=await import('node:fs');
 const source=readFileSync(new URL('../apps/MaterialSourcing/request-lifecycle-ui.js',import.meta.url),'utf8');
 assert.doesNotMatch(source,/gradient descent|backpropagation|fine.?tun(e|ing)|training loop|optimizer\.step|model\.parameters/i);
});

test('warehouse request queue is presented as Release Queue',async()=>{
 const {readFileSync}=await import('node:fs');
 const module=readFileSync(new URL('../apps/MaterialSourcing/request-lifecycle-ui.js',import.meta.url),'utf8');
 const {materialNavigation}=await import('../apps/MaterialSourcing/presentation.js');
 assert.match(module,/state\.role==='WAREHOUSE'\?'Release Queue':'Request Queue'/);
 for(const [role,label] of [['WAREHOUSE','Release Queue'],['REQUESTOR','Request Queue']]){
  const {views}=materialNavigation({features:{role,canViewMaterials:true}});
  assert.equal(views.find(view=>view.attributes?.['data-ms-request-view']==='queue').label,label);
 }
});

test('request attachments require matching supported extension and MIME type',()=>{
 const file=(name,type,size=10)=>({name,type,size});
 assert.deepEqual(validateMaterialRequestAttachment(file('quote.pdf','application/pdf')),{name:'quote.pdf',mimeType:'application/pdf',sizeBytes:10});
 assert.deepEqual(validateMaterialRequestAttachment(file('quote.pdf','')),{name:'quote.pdf',mimeType:'application/pdf',sizeBytes:10});
 assert.throws(()=>validateMaterialRequestAttachment(file('quote.pdf','image/png')),/MIME type does not match/);
 assert.throws(()=>validateMaterialRequestAttachment(file('payload.exe','application/octet-stream')),/not supported/);
 assert.throws(()=>validateMaterialRequestAttachment(file('large.pdf','application/pdf',10*1024*1024+1)),/10 MB/);
});

test('uncertain attachment registration preserves the uploaded object for reconciliation',()=>{
 assert.equal(shouldRemoveUnregisteredAttachment(new Error('permission denied')),true);
 const uncertain=Object.assign(new Error('receipt lost'),{mayHaveCommitted:true});
 assert.equal(shouldRemoveUnregisteredAttachment(uncertain),false,'unknown registration state must preserve the object');
 assert.equal(shouldRemoveUnregisteredAttachment(uncertain,true),false,'committed metadata must preserve the object');
 assert.equal(shouldRemoveUnregisteredAttachment(uncertain,false),true,'confirmed absent metadata permits cleanup');
});

test('legacy paging scans through empty local matches without premature empty results',async()=>{
 const cursors=[];
 const api={rpc:async(_name,args)=>{
  cursors.push(args.p_cursor);
  assert.deepEqual(args.p_sort,{materialRequestView:'mine'});
  return cursors.length===3?{items:[request],cursor:null}:
   {items:[{...request,creator:{id:otherId}}],cursor:String(cursors.length*50)};
 }};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 const found=await client.list({view:'mine'});
 assert.deepEqual(cursors,[null,'50','100']);
 assert.deepEqual(found,{items:[request],cursor:null});
});

test('legacy scan stays bounded and detects a no-progress response',async()=>{
 let calls=0;
 const api={rpc:async()=>({items:[],cursor:String(++calls*50)})};
 const client=createRequestLifecycleClient({api,workspaceId,userId,role:'REQUESTOR',capabilities:projection('REQUESTOR')});
 assert.deepEqual(await client.list(),{items:[],cursor:'200'});
 assert.equal(calls,4);
 api.rpc=async()=>({items:[],cursor:'200'});
 await assert.rejects(client.list({cursor:'200'}),/invalid response/);
});
