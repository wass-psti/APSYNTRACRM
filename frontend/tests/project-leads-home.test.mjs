import test from "node:test";
import assert from "node:assert/strict";
import {loadHomeSnapshot} from "../apps/ProjectLeads/home-data.js";
test("home counts only signed first-page records and retains recent order",async()=>{
 const calls=[],items=Array.from({length:25},(_,i)=>({id:String(i),stage:{key:["engineering","quoted","stuck","open"][i%4]}}));
 const data=await loadHomeSnapshot({async registry(args){calls.push(["leads",args]);return {items,nextCursor:{id:"next"}};},async clients(args){calls.push(["clients",args]);return {items:[{}],nextCursor:null};}});
 assert.deepEqual(data.cards.map(c=>c.value),[25,7,6,6,1]);assert.deepEqual(data.recent,items.slice(0,8));assert.equal(data.leadsHaveMore,true);assert.equal(data.clientsHaveMore,false);
 assert.deepEqual(calls,[["leads",{limit:25}],["clients",{limit:25}]]);
});
test("empty snapshot and rejected read never substitute fake totals",async()=>{
 const empty=async()=>({items:[],nextCursor:null});
 const data=await loadHomeSnapshot({registry:empty,clients:empty});assert.deepEqual(data.cards.map(c=>c.value),[0,0,0,0,0]);assert.deepEqual(data.recent,[]);
 await assert.rejects(loadHomeSnapshot({registry:async()=>{throw Error("Unavailable");},clients:empty}),/Unavailable/);
});
