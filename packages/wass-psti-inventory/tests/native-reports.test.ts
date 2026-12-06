import test from "node:test";
import assert from "node:assert/strict";
import {reportCsv,type ReportQuery} from "../lib/inventory-reports.ts";
import {createNativeInventoryRepository,inventoryErrorMessage,normalizeCount} from "../lib/native-inventory.ts";
const workspaceId="00000000-0000-4000-8000-000000000001",userId="20000000-0000-4000-8000-000000000001";
const query:ReportQuery={kind:"stock",company:"WASS",from:null,through:null};
const row={key:"a",company:"WASS" as const,counterparty:null,cells:["=1+1","Test","WASS","Room","pcs","999999999999999.999","0.000","999999999999999.999"]};
test("report CSV preserves exact numeric text and neutralizes formula text",()=>{
  const csv=reportCsv("stock",[row]);
  assert(csv.includes('"\'=1+1"'));assert(csv.includes('"999999999999999.999"'));
});
test("signed report rejects wrong scope, malformed numeric values and repeated cursor",async()=>{
  const envelope={contract:"inventory-report-v1",workspaceId,actorId:userId,kind:"stock",companyCode:"WASS",from:null,through:null};
  let response:unknown={...envelope,records:[row],nextCursor:null};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  assert.deepEqual((await repo.report(query)).records,[row]);
  response={...envelope,records:[{...row,company:"PSTI"}],nextCursor:null};
  await assert.rejects(repo.report(query),/report row/);
  response={...envelope,records:[{...row,cells:[...row.cells.slice(0,5),"=1","0.000","1.000"]}],nextCursor:null};
  await assert.rejects(repo.report(query),/report row/);
  response={...envelope,records:[row],nextCursor:"a"};await assert.rejects(repo.report(query,"a"),/pagination/);
});
test("over-receipt conflict has a quantity-specific message",()=>{
  assert.match(inventoryErrorMessage({code:"PT409",message:"Receipt exceeds outstanding purchase quantity"}),/exceeds the outstanding/);
  assert.match(inventoryErrorMessage({code:"PT409",message:"Purchase changed or unavailable"}),/another session/);
});

test("absolute counts accept zero and reject negative or excess precision",()=>{
  assert.equal(normalizeCount("0"),"0.000");assert.equal(normalizeCount("1.125"),"1.125");
  for(const v of ["-1","0.0001","NaN",""])assert.throws(()=>normalizeCount(v));
});
test("duplicate delivery error is specific without weakening other uniqueness messages",()=>{
  assert.match(inventoryErrorMessage({code:"23505",message:'duplicate key value violates unique constraint "inventory_purchase_receipt_ref"'}),/already been received/);
  assert.match(inventoryErrorMessage({code:"23505",message:"other unique constraint"}),/SKU or identifier/);
});
