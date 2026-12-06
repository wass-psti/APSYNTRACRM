import test from "node:test";
import assert from "node:assert/strict";
import {reportCsv,reportDefinitions,type ReportQuery,type ReportRow} from "../lib/inventory-reports.ts";
import {reportXlsx} from "../lib/inventory-report-xlsx.ts";
import {strFromU8,unzipSync} from "fflate";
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

test("replenishment policy receipt validates exact values and scope",async()=>{
  const id="20000000-0000-4000-8000-000000000102",unitId="20000000-0000-4000-8000-000000000021";
  const envelope={workspaceId,actorId:userId,contract:"inventory-replenishment-policy-v1",companyCode:"WASS",itemId:id,itemVersion:"1",unitId,minimum:"2.000",archived:false};
  let response:unknown={...envelope,version:"0",reorder:null,maximum:null,valid:false};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  const policy=await repo.replenishmentPolicy("WASS",id);
  const commandId="50000000-0000-4000-8000-000000000001";
  response={...envelope,commandId,version:"1",reorder:"5.000",maximum:"10.000",valid:true};
  assert.equal((await repo.saveReplenishmentPolicy(commandId,policy,"5","10")).maximum,"10.000");
  response={...response as object,maximum:"4.000"};
  await assert.rejects(repo.saveReplenishmentPolicy(commandId,policy,"5","10"),/Invalid replenishment/);
});

test("identifier lookup is exact and enforces returned company and code",async()=>{
  const item={id:"20000000-0000-4000-8000-000000000102",workspace_id:workspaceId,company_code:"WASS",sku:"QA-ITEM-001",
    name:"Fixture item",version:1,category_id:"20000000-0000-4000-8000-000000000022",unit_id:"20000000-0000-4000-8000-000000000023",
    archived_at:null,identifiers:[{kind:"barcode",value:"QA-BAR-001"},{kind:"qr",value:"APSYNTRA-INV:WASS:QA-ITEM-001"}]};
  const envelope={contract:"inventory-identifier-lookup-v1",workspaceId,actorId:userId,companyCode:"WASS",truncated:false};
  let response:unknown={...envelope,records:[item]};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  assert.deepEqual(await repo.lookupIdentifier("WASS","QA-BAR-001"),{records:[item],truncated:false});
  response={...envelope,companyCode:"PSTI",records:[item]};
  await assert.rejects(repo.lookupIdentifier("WASS","QA-BAR-001"),/scope/);
  response={...envelope,records:[{...item,identifiers:[]}]};
  await assert.rejects(repo.lookupIdentifier("WASS","QA-BAR-001"),/do not match/);
});
test("receipt report permits explicitly uncaptured legacy unit price only",async()=>{
  const receipt={key:"a",company:"WASS" as const,counterparty:null,
    cells:["PO-1","DEL-1","2026-12-06 10:00:00","WASS","Supplier","SKU-1","Item","Room","pcs","1.000","Not captured","Not captured"]};
  const envelope={contract:"inventory-report-v1",workspaceId,actorId:userId,kind:"receipts",companyCode:"WASS",from:null,through:null};
  let response:unknown={...envelope,records:[receipt],nextCursor:null};
  const repo=createNativeInventoryRepository({workspaceId,userId,signal:new AbortController().signal,api:{async rpc(){return response;}}});
  assert.equal((await repo.report({kind:"receipts",company:"WASS",from:null,through:null})).records.length,1);
  response={...envelope,records:[{...receipt,cells:[...receipt.cells.slice(0,10),"unknown","Not captured"]}],nextCursor:null};
  await assert.rejects(repo.report({kind:"receipts",company:"WASS",from:null,through:null}),/report row/);
});

test("XLSX export is a valid ZIP-based workbook with exact text cells and safe formula handling",()=>{
  const workbook=reportXlsx(query,[{...row,cells:["=1+1","Test & relay","WASS","Room","pcs","999999999999999.999","0.000","999999999999999.999"]}]);
  assert.equal(workbook[0],0x50);assert.equal(workbook[1],0x4b);
  const files=unzipSync(workbook);
  assert.deepEqual(Object.keys(files).sort(),[
    "[Content_Types].xml","_rels/.rels","xl/_rels/workbook.xml.rels","xl/styles.xml","xl/workbook.xml","xl/worksheets/sheet1.xml"
  ]);
  const sheet=strFromU8(files["xl/worksheets/sheet1.xml"]);
  assert.match(sheet,/mergeCell ref="A1:H1"/);
  assert.match(sheet,/autoFilter ref="A5:H6"/);
  assert.ok(sheet.includes('r="A5" s="1" t="inlineStr"><is><t xml:space="preserve">SKU</t>'));
  assert.ok(sheet.includes('r="A6" s="0" t="inlineStr"><is><t xml:space="preserve">=1+1</t>'));
  assert.ok(sheet.includes("Test &amp; relay"));
  assert.ok(sheet.includes("999999999999999.999"));
  assert.equal(sheet.includes("<f"),false);
});
test("XLSX export rejects malformed rows, company mismatch and oversized reports",()=>{
  assert.throws(()=>reportXlsx(query,[{...row,cells:["short"]}]),/does not match/);
  assert.throws(()=>reportXlsx(query,[{...row,company:"PSTI"}]),/selected company/);
  assert.throws(()=>reportXlsx(query,Array.from({length:10001},()=>row)),/10,000-row/);
});

test("XLSX export includes transfers when the selected company is the destination",()=>{
  const transferQuery:ReportQuery={kind:"transfers",company:"PSTI",from:null,through:null};
  const transferRow:ReportRow={
    key:"transfer-1",company:"WASS",counterparty:"PSTI",
    cells:Array.from({length:reportDefinitions.transfers.columns.length},(_,index)=>"value-"+index)
  };
  assert.doesNotThrow(()=>reportXlsx(transferQuery,[transferRow]));
  assert.throws(()=>reportXlsx(transferQuery,[{...transferRow,counterparty:null}]),/selected company/);
});
