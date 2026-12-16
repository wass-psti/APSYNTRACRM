import test from 'node:test';
import assert from 'node:assert/strict';
import {administration} from '../fueltrans/administration39.js';
import {escapeHTML} from '../fueltrans/ticket-domain.js';

const args={h:escapeHTML,base:'#/fueltrans',logo:'logo.webp',elapsed:120,
 members:[{user_id:'a',display_name:'<Robin>',status:'active',enabled:true}],
 allowRoute:route=>route!=='handover',
 records:[{id:'abc',ticket_number:'UNI-123',status:'Open',client_code:'UNIOIL',
  payload:{priorityLevel:'Critical',systemType:'POS'}}],
 events:Array.from({length:12},()=>({ticket_id:'abc',actor_user_id:'a',event_type:'ticket.created'}))
};
test('Administration renders all groups, scoped controls and the latest ten events',()=>{
 const html=administration(args);
 const nav=html.match(/<nav.*?<\/nav>/s)[0];
 assert.equal(nav.match(/<a |<button /g).length,20);
 for(const group of ['Core','Security','Operations','System'])assert.ok(nav.includes('>'+group+'<'));
 assert.equal(html.match(/Ticket Opened/g).length,10);
 assert.match(html,/UNI-123/);
 assert.match(html,/&lt;Robin&gt;/);
 assert.doesNotMatch(html,/\/handover/);
 assert.match(html,/data-admin-section="recovery"/);
});
test('Missing metrics are distinguished from zero tickets',()=>{
 const html=administration({...args,records:null,events:null});
 assert.match(html,/Performance Degraded/);
 assert.match(html,/Ticket metrics unavailable/);
 assert.match(html,/Activity unavailable/);
});
