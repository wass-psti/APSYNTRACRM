import test from "node:test";
import assert from "node:assert/strict";
import {additionalViews,readProjectPage,dashboardSummary,configurationGroups} from "../apps/ProjectLeads/additional-workspace-data.js";
const row=(id,key,assignees=[])=>({id,stage:{key,label:key},assignees});
test("only four new navigation destinations",()=>assert.deepEqual(additionalViews,["knowledge","projects","dashboards","settings"]));
test("projects use persisted project identities and skip nonconverted leads",async()=>{
 const calls=[],a=row("a","po_received"),b=row("b","po_received"),c=row("c","open"),cursor={id:"prev"},nextCursor={id:"next"};
 const result=await readProjectPage({registry:async args=>{calls.push(args);return {items:[a,b,c],nextCursor};},handover:async id=>{calls.push(id);return {lead:{id},project:id==="a"?{id:"project",code:"PRJ-001"}:null,handover:{managerName:"Manager",completedAt:null}};}},{stage:"po_received",query:"test",cursor});
 assert.deepEqual(calls,[{limit:10,stage:"po_received",query:"test",cursor},"a","b"]);
 assert.deepEqual(result,{items:[{lead:a,project:{id:"project",code:"PRJ-001"},manager:"Manager",completedAt:null}],nextCursor});
});
test("completed project listing does not invent identity, and unavailable reads fail rather than return empty",async()=>{
 const lead=row("a","handed_over"),registry=async()=>({items:[lead],nextCursor:null});
 await assert.rejects(readProjectPage({registry,handover:async()=>null}),/unavailable/);
 await assert.rejects(readProjectPage({registry,handover:async()=>({lead:{id:"other"},project:null})}),/unavailable/);
 await assert.rejects(readProjectPage({registry,handover:async()=>{throw Error("network");}}),/network/);
 const empty=await readProjectPage({registry:async()=>({items:[],nextCursor:null}),handover:()=>{throw Error("unexpected");}});
 assert.deepEqual(empty,{items:[],nextCursor:null});
 await assert.rejects(readProjectPage({registry},{stage:"invalid"}),/Invalid project/);
});
test("dashboard values are page-scoped and stage distribution reconciles",()=>{
 const rows=[row("1","engineering",[{}]),row("2","costing"),row("3","quoted"),row("4","handed_over",[{}]),row("5","engineering")];
 const summary=dashboardSummary(rows);assert.deepEqual([summary.total,summary.engineering,summary.quoted,summary.handedOver,summary.unassigned],[5,3,1,1,3]);
 assert.equal(summary.stages.reduce((n,r)=>n+r.count,0),rows.length);
 assert.deepEqual(dashboardSummary([]),{total:0,engineering:0,quoted:0,handedOver:0,unassigned:0,stages:[]});
});
test("settings project only existing configuration definitions",()=>{
 const config={stages:[{key:"new",label:"New"}],types:[],sources:[],lostReasons:[],currencies:[{code:"PHP"}],assignees:[{id:"not shown"}]};
 assert.deepEqual(configurationGroups(config),[["Lead stages",config.stages],["Lead types",config.types],["Lead sources",config.sources],["Lost reasons",config.lostReasons],["Currencies",config.currencies]]);
});
