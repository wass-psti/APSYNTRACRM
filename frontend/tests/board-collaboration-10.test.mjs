import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeBoardSavedView} from '../board/presentation/saved-view-state.js';
import {createBoardDiscussionClient} from '../board/presentation/board-discussion-service.js';
import {renderColumnMenu} from '../board/presentation/column-menu-monday.js';
const keys={filter:['record','col:a'],sort:['col:a'],group:['col:a'],layout:['record','col:a','col:b'],pin:['record','col:a']};
const id='11111111-1111-4111-8111-111111111111';
const secret='col:hidden';
test('saved views round-trip authorized settings and remove stale restricted references',()=>{
 const config=normalizeBoardSavedView({filters:{quick:[{key:'col:a',value:'v:Done'},{key:secret,value:'SECRET'}],groups:[{join:'and',rules:[{key:'col:a',op:'contains',value:'Done'},{key:secret,op:'is',value:'SECRET'}]}]},sort:[{key:'col:a',direction:'desc'},{key:secret,direction:'desc'}],grouping:{key:'col:a',direction:'desc',scope:'column',showEmpty:true},layout:{columns:['col:a',secret,'record'],hidden:['col:b',secret],widths:{'col:a':200,[secret]:400}},pin:'col:a',display:{header:2,item:3,rules:[{key:'col:a',scope:'cell',condition:'eq',value:'Done',color:'#f9c9f3'},{key:secret,condition:'eq',value:'SECRET',color:'#f9c9f3'}]}},keys);
 assert.equal(JSON.stringify(config).includes('SECRET'),false);
 assert.equal(JSON.stringify(config).includes(secret),false);
 assert.deepEqual(config.sort,[{key:'col:a',direction:'desc'}]);
 assert.equal(config.grouping.key,'col:a');assert.equal(config.pin,'col:a');
 assert.deepEqual(config.layout.columns,['col:a','record','col:b']);assert.deepEqual(config.layout.hidden,['col:b']);
 assert.equal(config.layout.widths['col:a'],200);assert.equal(config.display.item,3);assert.equal(config.display.rules.length,1);
 assert.deepEqual(normalizeBoardSavedView(config,keys),config);
});
test('saved views handle malformed payload without introducing foreign columns',()=>{
 const config=normalizeBoardSavedView({filters:{quick:[null],groups:[null]},sort:[null],grouping:{key:secret},layout:{columns:[null,secret],hidden:['record',secret],widths:{'record':9999}},pin:secret,display:{rules:[null]}},keys);
 assert.equal(config.grouping.key,'');assert.equal(config.pin,'');assert.equal(config.layout.widths.record,600);
 assert.deepEqual(config.layout.columns,keys.layout);assert.deepEqual(config.layout.hidden,[]);
});
test('discussion writes and reads check signed scope before and after RPC',async()=>{
 const trace=[];let active=true;
 const client=createBoardDiscussionClient({boardId:id,verify:async()=>{trace.push('verify');if(!active)throw Error('revoked');},assertCurrent:()=>{trace.push('assert');if(!active)throw Error('stale');},api:{rpc:async(name,args,flags)=>{trace.push(name);assert.equal(args.p_board_id,id);assert.equal(flags.freshRead,true);if(name.endsWith('read_v1'))return {posts:[],can_post:true};assert.equal(args.p_body,'hello');return id;}}});
 assert.deepEqual(await client.read(),{posts:[],can_post:true});
 assert.equal(await client.create(' hello ',null,id),id);
 assert.deepEqual(trace,['verify','assert','wm_board_discussion_read_v1','assert','verify','assert','wm_board_discussion_create_v1','assert']);
 assert.throws(()=>client.create(' ',null,id),/Enter an update/);
 active=false;await assert.rejects(client.read(),/revoked/);
});
test('ordinary column menu exposes the Status notification flyout and separate duplicate choices',()=>{
 const html=renderColumnMenu({key:'col:a',name:'Status',type:'status',ordinary:true,can:{duplicate:true,filter:true},settings:[['column-status-notifications','Set status notifications','bell'],['divider'],['column-status-required','Set column as required','required-column']]});
 assert.match(readFileSync(new URL('../app.js',import.meta.url),'utf8'),/cp-board-type-menu/);assert.match(html,/data-mb145-panel="notifications"/);
 assert.match(html,/Column only/);assert.match(html,/Column and cell values/);
 const text=renderColumnMenu({key:'col:b',name:'Text',type:'text',ordinary:true,can:{duplicate:true},settings:[['column-customize','Customize Text column','settings']]});
 assert.doesNotMatch(text,/Set status notifications|Set column as required|Set width|Change column type/);
});
test('all toolbar entry points delegate to the signed saved view manager',()=>{
 for(const file of ['toolbar-filter','toolbar-search-sort','toolbar-group-by','toolbar-pin-columns','toolbar-display-options','presentation']){
 const source=readFileSync(new URL('../board/presentation/'+file+'.js',import.meta.url),'utf8');assert.match(source,/data-board-saved-views/,file);
 }
});
