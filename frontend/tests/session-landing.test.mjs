/** CP-CRM-LANDING-01: a phone opens Home, not the app that was left open. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldOpenHome,rememberPlace,readLastPlace,isLastPlace,watchLanding,LAST_PLACE_KEY,BREAK_MS,REOPENED_MS} from '../session-landing.js';

const now=1e12,hash='#/fueltrack';
const at=(away,more={})=>shouldOpenHome({hash,last:{hash,at:now-away},now,phone:true,...more});
const memory=()=>{const map=new Map();return {getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};};

test('reopening the browser on a phone leaves the last app for Home',()=>{
 assert.equal(at(REOPENED_MS),true);
 assert.equal(at(5*3600000),true);
 assert.equal(at(5*3600000,{phone:false}),false,'computers keep their place');
});
test('refreshing, or a tab the phone put to sleep, keeps the page unless it was a real break',()=>{
 assert.equal(at(5000),false);
 assert.equal(at(5*60000,{navigation:'reload'}),false);
 assert.equal(at(5*60000,{discarded:true}),false);
 assert.equal(at(BREAK_MS,{navigation:'reload'}),true);
});
test('links people open, shortcuts and first visits open what they point to',()=>{
 assert.equal(shouldOpenHome({hash:'#/boards/x/items/y',last:{hash,at:0},now,phone:true}),false);
 assert.equal(at(BREAK_MS,{shortcut:true}),false);
 assert.equal(shouldOpenHome({hash,last:null,now,phone:true}),false);
 assert.equal(shouldOpenHome({hash:'#/overview',last:{hash:'#/overview',at:0},now,phone:true}),false);
});
test('a missing or damaged record never blocks opening the CRM',()=>{
 const storage=memory();
 assert.equal(readLastPlace(storage),null);
 storage.setItem(LAST_PLACE_KEY,'{broken');assert.equal(readLastPlace(storage),null);
 assert.equal(readLastPlace(null),null);
 const blocked={getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}};
 rememberPlace(blocked,hash);assert.equal(readLastPlace(blocked),null);
 rememberPlace(storage,hash,now);assert.equal(isLastPlace(storage,hash),true);assert.equal(isLastPlace(storage,'#/tradelink'),false);
});
test('a page still in memory goes Home after a long break, but never over unfinished work',()=>{
 const realNow=Date.now;let time=now;Date.now=()=>time;
 try{
  for(const [away,free,want] of [[BREAK_MS,true,1],[BREAK_MS,false,0],[60000,true,0]]){
   const doc=Object.assign(new EventTarget(),{visibilityState:'visible'});
   const win=Object.assign(new EventTarget(),{document:doc,location:{hash},matchMedia:()=>({matches:true})});
   let went=0;watchLanding({win,storage:memory(),active:()=>true,canLeave:()=>free,goHome:()=>went++});
   doc.visibilityState='hidden';doc.dispatchEvent(new Event('visibilitychange'));time+=away;
   doc.visibilityState='visible';doc.dispatchEvent(new Event('visibilitychange'));
   assert.equal(went,want,away+' '+free);
  }
 }finally{Date.now=realNow;}
});
