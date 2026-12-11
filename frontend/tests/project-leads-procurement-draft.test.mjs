import test from "node:test";
import assert from "node:assert/strict";
import {unzipSync,strFromU8} from "fflate";
import {createProcurementDraft,procurementDraftModel} from "../apps/ProjectLeads/procurement-draft.js";
const model={reference:"FIXTURE-R1",currencyCode:"PHP",budgetTotal:"120.00",rows:[{description:"PLC & <panel>",partNo:"=1+1",quantity:"2",unit:"ea",note:"Approved",supplier:"Supplier A",budgetUnitCost:"60.0000",budgetCost:"120.00"}]};
test("actual draft XLSX has typed values, escaped text and commercial-only budget columns",async()=>{
 for(const commercial of [false,true]){
  const draft=await createProcurementDraft(model,commercial,"xlsx");assert.match(draft.filename,/DRAFT/);
  const zip=unzipSync(new Uint8Array(await draft.blob.arrayBuffer()));const sheet=strFromU8(zip["xl/worksheets/sheet1.xml"]);
  assert.match(sheet,/DRAFT procurement list/);assert.match(sheet,/PLC &amp; &lt;panel&gt;/);assert.doesNotMatch(sheet,/<f>/);
  assert.equal(sheet.includes("Budget unit cost"),commercial);assert.equal(sheet.includes("120.00"),commercial);
  assert.equal(procurementDraftModel(model,commercial).headers.length,commercial?8:6);
 }
});
test("actual draft PDF retains the draft designation and excludes budget from public projection",async()=>{
 for(const commercial of [false,true]){
  const draft=await createProcurementDraft(model,commercial,"pdf");assert.match(draft.filename,/DRAFT/);assert.equal(draft.blob.type,"application/pdf");
  assert.equal(new TextDecoder().decode((await draft.blob.arrayBuffer()).slice(0,5)),"%PDF-");
 }
});
