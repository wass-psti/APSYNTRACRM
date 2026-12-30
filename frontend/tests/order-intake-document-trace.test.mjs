import test from 'node:test';
import assert from 'node:assert/strict';
import {OrderIntakeOperationalClient} from '../order-intake-operational-client.js';
import {renderOrderIntake} from '../order-intake-ui.js';
import {orderIntakeHref,parseOrderIntakeRoute} from '../order-intake-route.js';

const order={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
 record_kind:'legacy',revision:3,po_number:'Fixture PO',po_file_reference:'https://example.test/not-verified',
 confirmation_reference:'historical-marker'};
const file={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',order_id:order.id,workspace_id:order.workspace_id,
 record_kind:order.record_kind,order_revision:2,category:'client_po',filename:'<client>.pdf',stored:true,byte_count:575};
const audit={...file,id:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',category:'generated_confirmation',
 filename:'Previously generated confirmation',stored:false,byte_count:null};
const trace={rows:[file,audit],hasMore:false};
const route=parseOrderIntakeRoute(orderIntakeHref('all-orders',{},order.id));
const render=documents=>renderOrderIntake({route,snapshot:{rows:[order],hasMore:false},record:{row:order,documents}});

test('signed document trace reads one order and metadata only, with a bounded first page',async()=>{
 let rows=[file,audit],calls=[];
 const auth={isSignedIn:true,userId:'fixture',authorized:async(path,options)=>{calls.push([path,options]);return rows;}};
 const client=new OrderIntakeOperationalClient({auth,api:{},workspaceId:order.workspace_id});
 assert.deepEqual(await client.documentTrace(order),trace);
 const [path,options]=calls[0];
 const [endpoint,query]=path.split('?'),params=new URLSearchParams(query);
 assert.equal(endpoint,'/rest/v1/order_intake_document_registry');
 for(const [key,value] of Object.entries({workspace_id:order.workspace_id,order_id:order.id,record_kind:order.record_kind})){
  assert.equal(params.get(key),'eq.'+value);
 }
 assert.equal(params.get('limit'),'21');
 assert.doesNotMatch(params.get('select'),/content|base64|sha256/);
 assert.equal(options.retryableRead,true);
 rows=Array.from({length:21},(_,i)=>({...file,id:'file-'+i}));
 const page=await client.documentTrace(order);
 assert.equal(page.rows.length,20);
 assert.equal(page.hasMore,true);
 rows=[{...file,order_id:'wrong-order'}];
 await assert.rejects(client.documentTrace(order),/document trace/);
 auth.isSignedIn=false;
 await assert.rejects(client.documentTrace(order),/Signed session required/);
});

test('drawer distinguishes stored files, audit-only confirmations, and historical references',()=>{
 const html=render(trace);
 assert.match(html,/Document traceability/);
 assert.match(html,/&lt;client&gt;\.pdf/);
 assert.match(html,/Stored file/);
 assert.match(html,/Client PO attachments/);
 assert.match(html,/Attach client PO PDF/);
 assert.equal((html.match(/data-oi-action="document-download"/g)||[]).length,1);
 assert.match(html,/Audit only · file not stored/);
 assert.match(html,/Order revision 2/);
 assert.match(html,/Historical client PO reference/);
 assert.match(html,/Historical confirmation reference/);
 assert.doesNotMatch(html,/https:\/\/example\.test\/not-verified|historical-marker| download[= >]/);
 const error=render({error:true});
 assert.match(error,/Document history could not be loaded/);
 assert.doesNotMatch(error,/No file or audit entries/);
 assert.match(render({rows:[],hasMore:false}),/No file or audit entries/);
 assert.match(render({...trace,hasMore:true}),/Showing the latest 20/);
});
