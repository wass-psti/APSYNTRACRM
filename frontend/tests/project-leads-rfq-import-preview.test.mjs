import test from "node:test";
import assert from "node:assert/strict";
import {buildRfqImportPreview,previewRfqClipboard,commitRfqClipboard} from "../apps/ProjectLeads/rfq-import-preview.js";
const line=(id,version=2)=>({id,version,description:id,quotedLeadTimeDays:15,supplierNote:"prior"});
const record={id:"rfq",leadId:"lead",status:"SENT",version:3,lines:[line("a"),line("b")]};
const mapping={id:0,quotedPrice:1,quotedCurrencyCode:2};
const currencies=[{code:"USD"},{code:"PHP"}];
const input={record,current:record,currencies,mapping,hasHeader:true,text:"id\tprice\tcurrency\na\t99999999999999.9999\t usd \nb\t0\tPHP"};
test("quotation preview preserves decimal strings and omitted optional fields",()=>{
 const r=buildRfqImportPreview(input);assert.equal(r.validCount,2);
 assert.deepEqual(r.rows[0].patch,{id:"a",version:2,quotedPrice:"99999999999999.9999",quotedCurrencyCode:"USD"});
 assert.equal(r.rows[0].values.quotedLeadTimeDays,15);assert.equal(r.rows[1].patch.quotedPrice,"0");
});
test("quotation preview maps quoted cells, blank lead time and explicit notes",()=>{
 const r=buildRfqImportPreview({...input,mapping:{...mapping,quotedLeadTimeDays:3,supplierNote:4},text:'id\tprice\tcurrency\tdays\tnote\na\t0001.2300\tPHP\t\t"line one\nline two"\nb\t\t\t0\t'});
 assert.equal(r.validCount,2);assert.equal(r.rows[0].patch.quotedPrice,"1.23");assert.equal(r.rows[0].patch.quotedLeadTimeDays,null);assert.equal(r.rows[0].patch.supplierNote,"line one\nline two");
 assert.equal(r.rows[1].patch.quotedPrice,null);assert.equal(r.rows[1].patch.quotedLeadTimeDays,0);assert.equal(r.rows[1].patch.supplierNote,"");
});
test("quotation preview diagnoses both duplicates, foreign identity and invalid fields",()=>{
 const r=buildRfqImportPreview({...input,mapping:{...mapping,quotedLeadTimeDays:3,supplierNote:4},text:"id\tprice\tcurrency\tdays\tnote\na\t1.23456\tZZZ\t3651\tbad\na\t-1\t\t1.5\tbad\nforeign\t2\tUSD\t1\tbad\nb\t3\tUSD"});
 assert.equal(r.validCount,0);assert.match(r.rows[0].errors.join(" "),/Duplicate.*precision.*inactive.*lead time/);
 assert.match(r.rows[1].errors.join(" "),/Duplicate/);assert.match(r.rows[2].errors.join(" "),/foreign/);assert.match(r.rows[3].errors.join(" "),/Missing mapped column/);
 assert.ok(r.rows.every(row=>row.patch===null));
});
test("quotation preview rejects malformed and duplicate mapping and invalid clipboard bounds",()=>{
 for(const bad of [{id:0,quotedPrice:0,quotedCurrencyCode:2},{id:0,quotedPrice:1},{...mapping,unknown:4},{...mapping,quotedPrice:80}]){
  assert.throws(()=>buildRfqImportPreview({...input,mapping:bad}),/distinct columns/);
 }
 assert.throws(()=>buildRfqImportPreview({...input,text:'id\tprice\tcurrency\na\t"unclosed'}),/Unclosed/);
 assert.throws(()=>buildRfqImportPreview({...input,text:"id\tprice\tcurrency"}),/1 to 200/);
 assert.throws(()=>buildRfqImportPreview({...input,text:Array(201).fill("a\t1\tUSD").join("\n"),hasHeader:false}),/1 to 200/);
});
test("quotation preview detects header and line revisions without rebasing",()=>{
 const header=buildRfqImportPreview({...input,current:{...record,version:4}});
 assert.equal(header.stale,true);assert.equal(header.validCount,0);
 const row=buildRfqImportPreview({...input,current:{...record,lines:[line("a",3),line("b")]}});
 assert.equal(row.validCount,1);assert.match(row.rows[0].errors.join(" "),/revision changed/);
 assert.throws(()=>buildRfqImportPreview({...input,current:{...record,status:"CANCELLED"}}),/current Sent/);
});
test("quotation preview uses only signed detail and catalog read methods",async()=>{
 const calls=[];
 const repository={catalog:async kind=>{calls.push(["catalog",kind]);return {currencies};},rfqs:async args=>{calls.push(["rfqs",args]);return {record};},saveRfqReply:()=>assert.fail("Preview must not write")};
 const r=await previewRfqClipboard(repository,record,{text:input.text,mapping,hasHeader:true});
 assert.equal(r.validCount,2);assert.deepEqual(calls,[["catalog","suppliers"],["rfqs",{id:"rfq",leadId:"lead"}]]);
});

test("confirmed import revalidates and submits one complete decimal batch",async()=>{
 const calls=[],confirmed=buildRfqImportPreview(input);
 const repository={catalog:async()=>{calls.push("catalog");return {currencies};},rfqs:async()=>{calls.push("detail");return {record};},saveRfqReply:async args=>{calls.push(args);return {record:{...record,version:4}};}};
 const receipt=await commitRfqClipboard(repository,record,input,confirmed);
 assert.equal(receipt.record.version,4);assert.deepEqual(calls,["catalog","detail",{leadId:"lead",id:"rfq",version:3,lines:confirmed.rows.map(row=>row.patch)}]);
});
test("confirmed import never saves invalid, changed or stale batches",async()=>{
 const confirmed=buildRfqImportPreview(input);let current=record,active=currencies;
 const repository={catalog:async()=>({currencies:active}),rfqs:async()=>({record:current}),saveRfqReply:()=>assert.fail("invalid import wrote")};
 await assert.rejects(commitRfqClipboard(repository,record,input,null),/Validate every/);
 await assert.rejects(commitRfqClipboard(repository,record,{...input,text:"id\tprice\tcurrency\na\t1\tUSD"},confirmed),/validation changed/);
 active=[{code:"PHP"}];await assert.rejects(commitRfqClipboard(repository,record,input,confirmed),/validation changed/);
 active=currencies;current={...record,version:4};await assert.rejects(commitRfqClipboard(repository,record,input,confirmed),e=>e.code==="PT409");
 current={...record,lines:[line("a",3),line("b")]};await assert.rejects(commitRfqClipboard(repository,record,input,confirmed),e=>e.code==="PT409");
});
test("confirmed import propagates server race and uncertain response without retry",async()=>{
 const confirmed=buildRfqImportPreview(input);let writes=0;const failure=Object.assign(Error("RFQ version or lifecycle changed"),{code:"PT409"});
 const repository={catalog:async()=>({currencies}),rfqs:async()=>({record}),saveRfqReply:async()=>{writes++;throw failure;}};
 await assert.rejects(commitRfqClipboard(repository,record,input,confirmed),e=>e===failure);
 assert.equal(writes,1);
 const lost=Error("Lost response");repository.saveRfqReply=async()=>{writes++;throw lost;};
 await assert.rejects(commitRfqClipboard(repository,record,input,confirmed),e=>e===lost);
 assert.equal(writes,2);
});
