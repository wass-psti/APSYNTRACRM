import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
 filterMyMaterialRequests,requestListFilter,validateMaterialRequestAttachment
} from '../apps/MaterialSourcing/request-workspace.js';

const actor='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';

test('My Requests filters the existing paged result by its persisted creator identity',()=>{
 const rows=[
  {id:'mine',creator:{id:actor}},
  {id:'theirs',creator:{id:other}},
  {id:'unknown',creator:null}
 ];
 assert.deepEqual(filterMyMaterialRequests(rows,actor),[rows[0]]);
 assert.deepEqual(filterMyMaterialRequests([],actor),[]);
});

test('request queue views use the existing server group filters and leave My Requests unfiltered',()=>{
 assert.deepEqual(requestListFilter('my'),{});
 assert.deepEqual(requestListFilter('queue'),{group:{request_queue:true}});
 assert.deepEqual(requestListFilter('release'),{group:{release_queue:true}});
});

test('attachment validation matches the existing private bucket allowlist and 10 MB limit',()=>{
 const file=(name,type,size=10)=>({name,type,size,arrayBuffer:async()=>new ArrayBuffer(size)});
 assert.deepEqual(validateMaterialRequestAttachment(file('quote.pdf','application/pdf')),{
  name:'quote.pdf',mimeType:'application/pdf',sizeBytes:10
 });
 assert.equal(validateMaterialRequestAttachment(file('quote.csv','text/csv')).mimeType,'text/csv');
 assert.throws(()=>validateMaterialRequestAttachment(file('payload.exe','application/octet-stream')),/not supported/);
 assert.throws(()=>validateMaterialRequestAttachment(file('quote.pdf','image/png')),/does not match/);
 assert.throws(()=>validateMaterialRequestAttachment(file('large.pdf','application/pdf',10*1024*1024+1)),/10 MB/);
});

test('request lifecycle uses only the established RPC contracts and signed private Storage bucket',()=>{
 const source=readFileSync(new URL('../apps/MaterialSourcing/request-workspace.js',import.meta.url),'utf8');
 for(const rpc of [
  'material_request_hub_list_requests','material_request_hub_get_request',
  'material_request_hub_create_request','material_request_hub_update_request',
  'material_request_hub_approve_request','material_request_hub_reject_request',
  'material_request_hub_release_request','material_request_hub_add_update',
  'material_request_hub_register_attachment'
 ])assert.ok(source.includes(rpc),'missing existing lifecycle RPC '+rpc);
 assert.match(source,/material-request-hub-attachments/);
 assert.match(source,/Authorization:'Bearer '\\+accessToken/);
 assert.doesNotMatch(source,/service_role|gradient descent|backpropagation|fine.?tun(e|ing)|train(ing)? loop/i);
});

test('native route exposes requests without changing role assignments or database schema',()=>{
 const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
 const screen=readFileSync(new URL('../apps/MaterialSourcing/native-screen.js',import.meta.url),'utf8');
 const data=readFileSync(new URL('../data.js',import.meta.url),'utf8');
 assert.match(screen,/data-action="mrh-native-requests"/);
 assert.match(screen,/data-ms-request-workspace/);
 assert.match(app,/case 'mrh-native-requests'/);
 assert.match(app,/materialSourcingFeatureProjection\(\)\.capabilities/);
 assert.match(data,/material_request_hub_create_request/);
 assert.match(data,/material_request_hub_register_attachment/);
 assert.doesNotMatch(app,/material_request_hub_admin_set_role|material_request_hub_memberships|module_role_assignments/);
});
