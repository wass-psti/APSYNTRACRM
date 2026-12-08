import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {summarizeLeads} from "../apps/ProjectLeads/RegistrySummary.js";

test("original registry KPI strip counts signed current-page data only",()=>{
 const items=[{stage:{key:"engineering"},assignees:[{id:"a"}]},{stage:{key:"costing"},assignees:[]},{stage:{key:"quoted"},assignees:[]},{stage:{key:"stuck"},assignees:[{id:"b"}]}];
 assert.deepEqual(summarizeLeads(items).map(x=>x[1]),[4,2,1,2,1]);
 assert.deepEqual(summarizeLeads([]).map(x=>x[1]),[0,0,0,0,0]);
});
test("original contract inventory is fully classified without asserting parity",()=>{
 const inventory=JSON.parse(readFileSync(new URL("../../docs/project-leads-native-operation-trace.json",import.meta.url),"utf8"));
 assert.equal(inventory.operations.length,156);
 assert.equal(new Set(inventory.operations.map(x=>x.id)).size,156);
 assert.ok(inventory.operations.every(x=>["implemented-contract","partial","adapted-platform","pending","deferred"].includes(x.nativeStatus)&&x.nativeGap&&Array.isArray(x.nativeContracts)));
 assert.equal(inventory.operations.filter(x=>x.nativeStatus==="deferred").length,2);
});
