import test from 'node:test';
import assert from 'node:assert/strict';
import {itemDrawerMarkup,itemMenuMarkup,itemMenuPosition,membersMarkup,itemUpdatesXlsx} from '../presentation/item-experience.js';
import {renderCreatorProfile} from '../presentation/creator-profile.js';
const person={id:'a',name:'A <User>',role:'viewer'};
test('drawer matches reference header and keeps unsupported controls unavailable',()=>{
 const html=itemDrawerMarkup({item:{title:'Test'},person,collaboration:{status:'LOCKED'}});
 assert.match(html,/data-aps-board-tip="A &lt;User&gt;"/);assert.match(html,/mb131-tab-add/);assert.match(html,/AI writing assistance unavailable/);assert.doesNotMatch(html,/No updates yet/);
});
test('drawer menu order, export authorization and placement',()=>{
 const menu=itemMenuMarkup({drawer:true});assert.deepEqual([...menu.matchAll(/data-mb129-action="([^"]+)"/g)].map(m=>m[1]),['members','export','move','link','archive','delete']);
 assert.match(menu,/data-mb129-action="export"[^>]*aria-disabled="true"/);
 assert.doesNotMatch(itemMenuMarkup({drawer:true,exportUpdates:true}),/data-mb129-action="export"[^>]*aria-disabled/);
 assert.deepEqual(itemMenuPosition({left:900,right:932,top:30,bottom:62},{width:264,height:250},{width:1000,height:800},{side:'left'}),{left:644,top:38});
});
test('member list never invents teams or subscriber roles',()=>{const html=membersMarkup([person],'a');assert.match(html,/Team membership search is unavailable/);assert.match(html,/Assigned user/);assert.match(html,/Item subscriber membership is unavailable/);assert.doesNotMatch(html,/Everyone at|crown/);});
test('item profile includes reference tabs and status tooltips, no invented current state',()=>{
 const html=renderCreatorProfile({...person,self:false},2026,{itemProfile:true});for(const label of ['Working status','Notifications','Language & region','Password','Session history'])assert.ok(html.includes(label));
 assert.equal((html.match(/name="mb131-working-status"/g)||[]).length,8);assert.match(html,/Indicate to others you are working outside/);assert.doesNotMatch(html,/type="radio"[^>]*checked/);assert.match(html,/These settings are read-only/);assert.doesNotMatch(renderCreatorProfile(person),/data-mb101-tab="working"/);
});
test('Excel export is valid ZIP only for verified update data; formula remains inline text',()=>{
 assert.throws(()=>itemUpdatesXlsx({status:'LOCKED'}));const bytes=itemUpdatesXlsx({status:'VERIFIED_READ',updates:[{body:'=1+1',createdAt:'2026-12-03'}]});assert.equal(new DataView(bytes.buffer).getUint32(0,true),0x04034b50);const raw=new TextDecoder().decode(bytes);assert.match(raw,/t="inlineStr"/);assert.match(raw,/=1\+1/);assert.doesNotMatch(raw,/<f>/);
});
