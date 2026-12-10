import test from "node:test";
import assert from "node:assert/strict";
import {buildRfqRequest,rfqResponseTemplate,rfqDocumentFilename,buildRfqRequestDefinition,readRfqRequest} from "../apps/ProjectLeads/rfq-request-document.js";
import {parseBoqClipboard} from "../apps/ProjectLeads/boq-clipboard.js";
import {buildRfqImportPreview} from "../apps/ProjectLeads/rfq-import-preview.js";
const record={id:"rfq",leadId:"lead",rfqNo:"RFQ-TEST",version:4,status:"SENT",supplier:{name:"Supplier"},lead:{name:"Project",leadNo:"LD-001"},
 currencyRequestedCode:"USD",replyDueDate:"2026-12-15",notes:"Request context",lineCount:2,history:[{internal:"confidential"}],
 lines:[{id:"00000000-0000-4000-8000-000000000001",rfqId:"rfq",version:2,description:'Panel "A"',quantity:"1.2345",unit:"pc",note:"=formula",quotedPrice:"99",supplierNote:"private"},
 {id:"00000000-0000-4000-8000-000000000002",rfqId:"rfq",version:1,description:"Second\nline",quantity:"99999999999999.9999",unit:"m",note:"context"}]};
test("request projects only supplier-facing fields without changing native snapshot",()=>{
 const before=JSON.stringify(record),request=buildRfqRequest(record);
 assert.equal(request.lines[0].quantity,"1.2345");assert.equal(request.lines[1].quantity,"99999999999999.9999");
 assert.equal(request.leadNo,"LD-001");assert.equal(request.dueDate,"2026-12-15");assert.equal(request.currency,"USD");
 assert.equal(JSON.stringify(record),before);assert.doesNotMatch(JSON.stringify(request),/private|confidential|quotedPrice/);
 assert.throws(()=>buildRfqRequest({...record,lines:[record.lines[0],record.lines[0]]}),/Invalid RFQ document line/);
});
test("original nine-column CSV escapes formulas and quotes, with blank response cells",()=>{
 const request=buildRfqRequest(record),csv=rfqResponseTemplate(request);
 assert.match(csv,/"RFQ line ID","Description","Quantity","Unit","Context note","Quoted unit price","Currency","Lead time days","Supplier note"\r\n/);
 assert.ok(csv.includes('"Panel ""A""","1.2345","pc","\'=formula","","","",""'));
 assert.ok(csv.includes('"Second\nline","99999999999999.9999","m","context","","","",""'));
 assert.equal(rfqDocumentFilename(request,"pdf"),"RFQ-TEST-r4-request.pdf");assert.equal(rfqDocumentFilename(request,"csv"),"RFQ-TEST-r4-response.csv");
});
test("TSV template round trips through the actual quotation mapping parser",()=>{
 const request=buildRfqRequest(record),rows=parseBoqClipboard(rfqResponseTemplate(request,"\t"));
 assert.equal(rows.length,3);assert.equal(rows[1][0],record.lines[0].id);assert.equal(rows[1][2],"1.2345");assert.deepEqual(rows[1].slice(5),["","","",""]);
 rows[1].splice(5,4,"99999999999999.9999","USD","0","Offer");
 rows[2].splice(5,4,"0","USD","","");
 const pasted=rows.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join("\t")).join("\n");
 const preview=buildRfqImportPreview({record,current:record,currencies:[{code:"USD"}],text:pasted,mapping:{id:0,quotedPrice:5,quotedCurrencyCode:6,quotedLeadTimeDays:7,supplierNote:8}});
 assert.equal(preview.validCount,2);assert.equal(preview.rows[0].patch.quotedPrice,"99999999999999.9999");
});
test("PDF definition includes supplier identity, revision, all requested lines and no reply values",()=>{
 const definition=buildRfqRequestDefinition(buildRfqRequest(record)),serialized=JSON.stringify(definition);
 for(const expected of ["RFQ-TEST","Revision 4","LD-001","Supplier","2026-12-15","USD","Request context",record.lines[0].id,"1.2345","99999999999999.9999"])assert.ok(serialized.includes(expected),expected);
 assert.doesNotMatch(serialized,/private|confidential|quotedPrice/);assert.equal(definition.pageSize,"A4");
});
test("document reads use exact signed scope and reject stale revisions",async()=>{
 const calls=[],repository={rfqs:async args=>{calls.push(args);return {record};}};
 assert.equal((await readRfqRequest(repository,record)).revision,4);assert.deepEqual(calls,[{id:"rfq",leadId:"lead"}]);
 repository.rfqs=async()=>({record:{...record,version:5}});
 await assert.rejects(readRfqRequest(repository,record),/revision changed/);
});
