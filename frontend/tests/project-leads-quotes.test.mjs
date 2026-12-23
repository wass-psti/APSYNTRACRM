import test from "node:test";
import assert from "node:assert/strict";
import {customerQuote,buildQuotePdfDefinition,quoteFields,validateQuotes,equalDecimal,quoteSnapshotFields} from "../apps/ProjectLeads/lead-quotes.js";
const id="87000000-0000-4000-8000-000000000002",line="87100000-0000-4000-8000-000000000001";
const snapshot={schemaVersion:1,leadName:"Fixture",clientName:"Customer",clientAddress:"Address",letterheadName:"Company",currencyCode:"PHP",minorUnit:2,taxRate:"12",taxName:"VAT",validityDate:"2026-12-31",showNotes:false,lines:[{boqLineId:line,position:1,description:"Item",quantity:"2",unit:"pc",note:"INTERNAL_ONLY",unitCost:"SECRET_COST",sellingUnitPrice:"135",lineTotal:"270.00"}],totals:{subtotal:"270.00",taxTotal:"32.40",grandTotal:"302.40",costTotal:"SECRET_COST"},fxSnapshot:"SECRET_FX"};
test("customer snapshot and document are explicit allowlists",()=>{
 const s=customerQuote(snapshot);assert.equal(s.lines[0].note,null);assert.equal(s.totals.grandTotal,"302.40");
 assert.doesNotMatch(JSON.stringify(s),/SECRET_|INTERNAL_ONLY|unitCost|fxSnapshot/);
 const model=buildQuotePdfDefinition({quoteNo:"QT-2026-0001",revision:1,status:"DRAFT",customerSnapshot:snapshot});
 assert.doesNotMatch(JSON.stringify(model),/SECRET_|INTERNAL_ONLY/);assert.match(JSON.stringify(model),/302.40/);
});
test("valid zero and missing price remain distinct",()=>{
 const zero={...snapshot,lines:[{...snapshot.lines[0],sellingUnitPrice:"0",lineTotal:"0.00"}]};assert.equal(customerQuote(zero).lines[0].lineTotal,"0.00");
 const pending={...zero,lines:[{...zero.lines[0],sellingUnitPrice:null,lineTotal:null}],totals:null};assert.throws(()=>customerQuote(pending));assert.equal(customerQuote(pending,true).totals,null);
 assert.equal(quoteFields({customerSnapshot:snapshot}).showNotes,false);
});
test("ordinary quote projection rejects commercial fields",()=>{
 const row={id:line,leadId:id,quoteNo:"QT-2026-0001",revision:1,version:1,status:"DRAFT",subtotal:"270",taxTotal:"32.4",grandTotal:"302.4",taxRate:"12",customerSnapshot:snapshot};
 const result={actor:{commercial:false},lead:{id,version:1},count:1,offset:0,limit:25,items:[row],followUps:[]};
 assert.equal(validateQuotes(result,id,null,0,25),result);
 assert.throws(()=>validateQuotes({...result,items:[{...row,costTotal:"200"}]},id,null,0,25));
});

test('exact decimal comparison and original null terms',()=>{assert.equal(equalDecimal('12345678901234.0001','12345678901234.0002'),false);assert.equal(equalDecimal('001.2000','1.2'),true);assert.equal(quoteSnapshotFields({customerSnapshot:{...snapshot,paymentTerms:null}}).paymentTerms,null);});
