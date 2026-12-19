import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConfirmation,calculateConfirmationItems,previewConfirmationAmounts,CONFIRMATION_ENTITIES,CONFIRMATION_CURRENCIES,confirmationEntity,confirmationVatRate,confirmationFinancialPreview} from '../order-intake-confirmation.js';
import {OrderIntakeOperationalClient} from '../order-intake-operational-client.js';
import {confirmationFields} from '../order-intake-confirmation-ui.js';
import {confirmationDefinition,createConfirmationPdf,confirmationDigest,confirmationFilename} from '../order-intake-confirmation-pdf.js';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const row={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',workspace_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',revision:1,record_kind:'native',po_number:'PO/001',client_name:'Fixture client',po_date:'2026-11-24',delivery_date:'2026-12-01',company:'WASS',currency:'PHP',po_amount:'112.00',vat_rate:'12'};
const input={entity:'watchdog-sales',currency:'PHP',quotation:'Q-001',payment:'30 days from delivery',warranty:'12 months, as agreed',signatory:'Alex P. Señagan',items:[{description:'Test equipment',quantity:'2',unit:'pc',unitPrice:'56.00'}]};
test('exact line rounding and native financial reconciliation',()=>{
 const doc=buildConfirmation(row,input);
 assert.equal(doc.total,'112.00');assert.equal(doc.vatExclusiveAmount,'100.00');assert.equal(doc.vatAmount,'12.00');
 assert.equal(calculateConfirmationItems([{description:'Part',unit:'pc',quantity:'0.125',unitPrice:'10.04'}]).total,'1.26');
 assert.throws(()=>buildConfirmation(row,{...input,items:[{...input.items[0],unitPrice:'55.99'}]}),/recorded VAT-inclusive/);
 assert.throws(()=>buildConfirmation(row,{...input,entity:'plc-systems'}),/differs/);
 assert.throws(()=>buildConfirmation(row,{...input,currency:'USD'}),/Verify the document currency/);
 assert.throws(()=>buildConfirmation(row,{...input,signatory:'Unknown'}),/signatory/);
});
test('historical missing fields require explicit verification; no guessed client or currency',()=>{
 const legacy={...row,record_kind:'legacy',company:null,client_name:null,po_date:null,vat_rate:null,currency:null};
 const draft={...input,client:'Confirmed client',poDate:'2026-11-24',vatRate:'0',vatClassification:'Zero-rated',currency:'JPY',confirmEntity:true};
 assert.throws(()=>buildConfirmation(legacy,draft),/Verify missing/);
 const doc=buildConfirmation(legacy,{...draft,confirmHistorical:true});
 assert.equal(doc.client,'Confirmed client');assert.equal(doc.currency,'JPY');assert.equal(doc.vatAmount,'0.00');
 assert.throws(()=>buildConfirmation({...legacy,po_amount:'112.001'},{...draft,confirmHistorical:true}),/exactly/);
});
test('three configured entity headers, eight currencies, escaping and unsigned designation',()=>{
 assert.equal(CONFIRMATION_ENTITIES.length,3);assert.equal(CONFIRMATION_CURRENCIES.length,8);
 assert.equal(confirmationEntity({company:'Mesopelagic Anglers'}),'');
 assert.match(confirmationFields({...row,po_number:'<script>'}),/&lt;script&gt;/);
 const doc=buildConfirmation(row,input);
 assert.equal(confirmationFilename(doc),'PO-Confirmation-PO-001.pdf');
 const def=JSON.stringify(confirmationDefinition(doc));
 assert.match(JSON.stringify(confirmationDefinition(doc).header()),/211-258-356-00000/);assert.match(def,/signature not applied/);
 assert.doesNotMatch(def,/procurement_expenses|gross_profit/);
});
test('real PDFMake bytes and digest for all three configured issuers',async()=>{
 for(const entity of CONFIRMATION_ENTITIES){
  const doc=buildConfirmation({...row,company:entity.name},{...input,entity:entity.id});
  const logo='data:image/png;base64,'+readFileSync(new URL('../assets/tradelink/'+entity.logoAsset,import.meta.url)).toString('base64');
  const blob=await createConfirmationPdf(doc,logo);
  const bytes=Buffer.from(await blob.arrayBuffer());
  assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>10000);
  assert.match(await confirmationDigest(blob),/^[0-9a-f]{64}$/);
 }
});

test('numeric preview is available before description and preserves exact document calculation',()=>{
 const blank={description:'',unit:'pc',quantity:'1',unitPrice:'0'};
 assert.deepEqual(previewConfirmationAmounts([blank]),{lines:['0.00'],total:'0.00'});
 assert.deepEqual(previewConfirmationAmounts([{...blank,quantity:'0.125',unitPrice:'10.04'},{...blank,quantity:'2',unitPrice:'3.25'}]),{lines:['1.26','6.50'],total:'7.76'});
 assert.throws(()=>calculateConfirmationItems([blank]));
 assert.throws(()=>previewConfirmationAmounts([{...blank,quantity:'-1'}]));
});


test('confirmation VAT classification, item delivery dates and unsigned title remain document-only',()=>{
 const doc=buildConfirmation(row,{...input,signatoryTitle:'General Manager',items:[{...input.items[0],deliveryDate:'2026-12-03'}]});
 assert.equal(doc.vatClassification,'VATable');
 assert.equal(doc.items[0].deliveryDate,'2026-12-03');
 assert.equal(doc.signatoryTitle,'General Manager');
 assert.equal(buildConfirmation(row,input).items[0].deliveryDate,row.delivery_date);
 assert.equal(row.delivery_date,'2026-12-01');
 assert.throws(()=>buildConfirmation(row,{...input,vatClassification:'VAT-exempt'}),/classification must match/);
 assert.throws(()=>buildConfirmation({...row,vat_rate:'0'},input),/Select the VAT classification/);
 assert.equal(buildConfirmation({...row,vat_rate:'0'},{...input,vatClassification:'VAT-exempt'}).vatAmount,'0.00');
 assert.equal(buildConfirmation({...row,vat_rate:'0'},{...input,vatClassification:'Zero-rated'}).vatClassification,'Zero-rated');
 assert.throws(()=>buildConfirmation(row,{...input,items:[{...input.items[0],deliveryDate:'2026-11-23'}]}),/cannot precede/);
 const definition=JSON.stringify(confirmationDefinition(doc));
 assert.match(definition,/December 3, 2026/);assert.match(definition,/12% \(VAT\)/);
 assert.match(definition,/General Manager/);assert.match(definition,/signature not applied/);
 assert.match(confirmationFields(row),/name="vatClassification"/);
 assert.match(confirmationFields(row),/name="signatoryTitle"/);
});

test('document defaults and exact reactive preview preserve historical source and explicit zero',()=>{
 const legacy={...row,record_kind:'legacy',po_amount:'521603',vat_rate:null,vat_exclusive_amount:null};
 const original=JSON.stringify(legacy);
 assert.equal(confirmationVatRate(legacy),'12');
 assert.equal(confirmationFinancialPreview(legacy).vatExclusiveAmount,'465716.96');
 assert.equal(confirmationFinancialPreview(legacy).vatAmount,'55886.04');
 assert.equal(confirmationFinancialPreview(legacy,{vatRate:'0'}).vatExclusiveAmount,'521603.00');
 assert.equal(confirmationFinancialPreview({...legacy,vat_rate:'0'},{vatRate:'12'}).vatAmount,'0.00');
 assert.equal(confirmationFinancialPreview({...legacy,po_amount:'521603.0000'}).vatExclusiveAmount,'465716.96');
 assert.equal(confirmationFinancialPreview({...legacy,po_amount:'521603.001'}).vatExclusiveAmount,null);
 assert.equal(confirmationFinancialPreview({...legacy,po_amount:null}).vatExclusiveAmount,null);
 const doc=buildConfirmation(legacy,{...input,confirmHistorical:true,items:[{...input.items[0],quantity:'1',unitPrice:'521603'}]});
 assert.equal(doc.vatRate,'12');assert.equal(doc.vatExclusiveAmount,'465716.96');assert.equal(doc.vatAmount,'55886.04');
 assert.equal(JSON.stringify(legacy),original);
 const markup=confirmationFields(legacy);
 assert.match(markup,/₱465,716.96/);assert.match(markup,/name="vatRate" type="text" value="12"/);
 assert.match(markup,/name="issuingEntity"[^>]*readonly/);assert.doesNotMatch(markup,/select name="entity"/);
 assert.match(markup,/select name="currency" required/);
 assert.match(confirmationFields({...legacy,company:null}),/select name="entity"/);
});
test('all eight document currencies are selectable with explicit verified correction and exact total',()=>{
 for(const currency of CONFIRMATION_CURRENCIES){
  const changed=currency!==row.currency;
  const draft={...input,currency,confirmCurrency:true};
  const doc=buildConfirmation(row,draft);
  assert.equal(doc.currency,currency);assert.equal(doc.total,'112.00');assert.equal(doc.vatExclusiveAmount,'100.00');
  assert.equal(Boolean(doc.currencyCorrectionVerified),changed);
  assert.equal(doc.recordedCurrency,changed?'PHP':undefined);
  if(changed){
   assert.equal(confirmationFinancialPreview(row,{currency}).vatExclusiveAmount,null);
   assert.throws(()=>buildConfirmation(row,{...draft,confirmCurrency:false}),/Verify the document currency/);
  }
  assert.equal(confirmationFinancialPreview(row,draft).vatExclusiveAmount,'100.00');
  assert.throws(()=>buildConfirmation(row,{...draft,items:[{...input.items[0],unitPrice:'50'}]}),/exactly/);
  assert.match(JSON.stringify(confirmationDefinition(doc)),/112\.00/);
 }
 assert.equal(row.currency,'PHP');
});


test('reference template maps source metadata, amounts and unsigned signatory; repeated letterhead and footer',()=>{
 const doc=buildConfirmation({...row,date_received:'2026-11-25',status:'Delivered',industry:'Manufacturing'},input);
 const def=confirmationDefinition(doc,undefined,new Date('2026-11-24T20:00:00Z'));
 assert.equal(def.pageSize,'A4');
 const content=JSON.stringify(def.content);
 for(const expected of ['PURCHASE ORDER CONFIRMATION','Date Received','November 25, 2026','Delivered','Manufacturing','ITEMS / SERVICES','ORDER DETAILS','TERMS & CONDITIONS','₱112.00','₱100.00','₱12.00','Fixture client','November 24, 2026','CONFIDENTIAL','signature not applied'])assert.ok(content.includes(expected),expected);
 assert.doesNotMatch(content,/Digitally Signed|digitally signed upon/);
 assert.match(JSON.stringify(def.header()),/TIN:/);
 assert.match(JSON.stringify(def.footer(2,3)),/Page 2 of 3/);
 assert.match(JSON.stringify(confirmationDefinition(buildConfirmation(row,input)).content),/Not recorded/);
 assert.equal(doc.total,'112.00');
});
test('reference PDF renders multipage item rows and extended warranty terms',async()=>{
 const items=Array.from({length:60},(_,i)=>({description:'Synthetic part '+(i+1),quantity:'1',unit:'pc',unitPrice:'2.00'}));
 const warranty=Array.from({length:40},(_,i)=>(i+1)+'. Fixture clause: '+('Synthetic warranty text for pagination testing. '.repeat(3))).join('\n');
 assert.ok(warranty.length>2000&&warranty.length<10000);
 const doc=buildConfirmation({...row,po_amount:'120.00'},{...input,items,warranty});
 const def=confirmationDefinition(doc);
 const table=def.content.find(node=>node.table?.headerRows===1).table;
 assert.equal(table.headerRows,1);assert.equal(table.body.length,62);assert.equal(table.body[0].length,6);
 assert.equal(doc.warranty,warranty.trim());
 const bytes=Buffer.from(await (await createConfirmationPdf(doc)).arrayBuffer());
 assert.equal(bytes.subarray(0,5).toString(),'%PDF-');
 assert.ok((bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length>=3);
 assert.throws(()=>buildConfirmation(row,{...input,warranty:'x'.repeat(10001)}),/warranty terms/);
});


test('hosted PDF text extraction confirms currency glyphs, terms, pagination and closing block',async t=>{
 const available=spawnSync('pdftotext',['-v'],{encoding:'utf8'});
 if(available.error?.code==='ENOENT'){
  if(process.env.OI_REQUIRE_PDF_TEXT==='1')assert.fail('Hosted runner requires pdftotext for PDF content verification');
  t.skip('pdftotext unavailable outside hosted validation');return;
 }
 assert.equal(available.status,0);
 const items=Array.from({length:60},(_,i)=>({description:'Synthetic part '+(i+1),quantity:'1',unit:'pc',unitPrice:'20.00'}));
 const warranty=Array.from({length:32},(_,i)=>(i+1)+'. Fixture clause: '+('Synthetic warranty text for pagination testing. '.repeat(3))).join('\n')+'\nFinal warranty marker.';
 const doc=buildConfirmation({...row,po_amount:'1200.00',date_received:'2026-11-25',status:'Delivered',industry:'Manufacturing'},{...input,items,warranty});
 const bytes=Buffer.from(await (await createConfirmationPdf(doc)).arrayBuffer());
 const extracted=spawnSync('pdftotext',['-layout','-','-'],{input:bytes,encoding:'utf8'});
 assert.equal(extracted.status,0,extracted.stderr);
 const pages=extracted.stdout.split('\f').filter(p=>p.trim());
 assert.ok(pages.length>=3);
 for(const [index,page] of pages.entries()){
  assert.match(page,/TIN:/);
  assert.match(page,new RegExp('Page '+(index+1)+' of '+pages.length));
 }
 for(const marker of ['PURCHASE ORDER CONFIRMATION','Synthetic part 1','Synthetic part 60','₱1,200.00','Final warranty marker.','signature not applied','CONFIDENTIAL:','Manufacturing','November 25, 2026'])assert.ok(extracted.stdout.includes(marker),marker);
 assert.ok(pages.filter(p=>p.includes('Description')&&p.includes('Unit Price')).length>=2);
 console.log('PDF extraction verified:',pages.length,'pages; repeated letterhead/footer and item headings; last item, exact peso amount, final warranty marker and unsigned designation');
});


test('reference layout groups dates and avoids blank warranty rows or orphan subclause headings',()=>{
 const warranty='1. Coverage: Fixture coverage.\n\n2. Procedure:\n(a) First fixture step.\n(b) Second fixture step.\n\n3. Completion: Final fixture clause.';
 const def=confirmationDefinition(buildConfirmation({...row,date_received:'2026-11-25'},{...input,warranty}));
 const dateBlock=def.content.find(node=>node.unbreakable&&node.stack?.[0]?.table);
 assert.ok(dateBlock);
 assert.deepEqual(dateBlock.stack[0].table.body.map(r=>r[0].text),['Date Received','Expected Delivery Date','Client','PO Date']);
 const heading=def.content.find(node=>node.unbreakable&&node.stack?.[0]?.columns?.[0]?.text==='2.');
 assert.ok(heading);
 assert.equal(heading.stack[1].text,'(a) First fixture step.');
 assert.equal(def.content.filter(node=>node.text===' ').length,0);
 assert.match(JSON.stringify(def.content),/Final fixture clause/);
});

test('recorded zero VAT classification survives conflicting form input, PDF, and audit',async()=>{
 const available=spawnSync('pdftotext',['-v'],{encoding:'utf8'});
 if(process.env.OI_REQUIRE_PDF_TEXT==='1')assert.equal(available.status,0);
 for(const [saved,submitted] of [['Zero-rated','VAT-exempt'],['VAT-exempt','Zero-rated']]){
  const source=Object.freeze({...row,vat_rate:'0',vat_classification:saved});
  const doc=buildConfirmation(source,{...input,vatClassification:submitted});
  assert.equal(doc.vatClassification,saved);
  assert.equal(doc.vatAmount,'0.00');
  assert.equal(doc.vatExclusiveAmount,'112.00');
  assert.match(confirmationFields(source),/name="vatClassification" disabled/);
  assert.doesNotMatch(confirmationFields({...source,vat_classification:null}),/name="vatClassification" disabled/);
  const pdf=await createConfirmationPdf(doc);
  const sha256=await confirmationDigest(pdf);
  if(available.status===0){
   const result=spawnSync('pdftotext',['-layout','-','-'],{input:Buffer.from(await pdf.arrayBuffer()),encoding:'utf8'});
   assert.equal(result.status,0,result.stderr);
   assert.ok(result.stdout.includes('0% ('+saved+')'));
   assert.ok(!result.stdout.includes('0% ('+submitted+')'));
  }
  let audit;
  const client=new OrderIntakeOperationalClient({workspaceId:source.workspace_id,auth:{isSignedIn:true,userId:"fixture-user"},api:{rpc:async(name,params)=>{
   assert.equal(name,'order_intake_record_confirmation');audit=params;
   return {id:params.p_id,sha256:params.p_sha256,generatedAt:'2026-12-20T00:00:00Z'};
  }}});
  await client.recordConfirmation(doc,'fixture-audit',sha256);
  assert.equal(audit.p_metadata.vatClassification,saved);
  assert.equal(audit.p_metadata.total,'112.00');
  assert.equal(audit.p_metadata.vatAmount,'0.00');
  assert.equal(audit.p_revision,source.revision);
  assert.equal(audit.p_sha256,sha256);
 }
});
