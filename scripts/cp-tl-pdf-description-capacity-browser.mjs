import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {renderTradeLinkSavedDocumentOutput} from '../frontend/tradelink-saved-document-output.js';
import {tradeLinkCompanyTemplateSnapshot} from '../frontend/tradelink-official-templates.js';
import {TRADELINK_MAX_DESCRIPTION_CHARS} from '../frontend/tradelink/limits.js';
const workspace='00000000-0000-4000-8000-000000000001',id='99999999-9999-4999-8999-999999999992';
const stamp='2026-12-17T01:00:00Z',profile='watchdog-opc';
const templateId=tradeLinkCompanyTemplateSnapshot(profile).id;
const css=await readFile(new URL('../frontend/apsyntra-styles.bundle.css',import.meta.url),'utf8');
const output=process.env.TL_DESCRIPTION_PDF_OUTPUT_DIR||'/tmp/cp-tl-pdf-description-capacity';
await mkdir(output,{recursive:true});
const repeated=('PDF-CAPACITY-START Technical specification dimensions tolerances materials installation and acceptance.'+String.fromCharCode(10)).repeat(400);
const longDescription=repeated.slice(0,TRADELINK_MAX_DESCRIPTION_CHARS-'PDF-CAPACITY-END'.length)+'PDF-CAPACITY-END';
const unbroken='X'.repeat(TRADELINK_MAX_DESCRIPTION_CHARS);
assert.equal(longDescription.length,TRADELINK_MAX_DESCRIPTION_CHARS);
const expected=[];
const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{})});
try{
 for(const type of ['esi','quotation','po','delivery','packing','payment']){
  const number='PDF-CAPACITY-'+type.toUpperCase();
  const content={documentType:type,documentNumber:number,vendorId:profile,templateId,
   customerName:'Synthetic PDF capacity client',customerAddress:'Synthetic Cebu address',
   customerContact:'Synthetic QA contact',customerEmail:'qa@example.test',customerPhone:'000-0000',
   currency:'PHP',vatType:'12',discountType:'fixed',discountValue:0,date:'2026-12-17',
   validity:'30 days',deliveryCommitment:'4 weeks',paymentTerms:'Net 30',
   terms:'Synthetic PDF terms and conditions.',
   items:type==='payment'?[]:[{id:'line-1',kind:'item',description:longDescription,quantity:1,unit:'unit',unitPrice:100}],
   paymentParticulars:type==='payment'?longDescription:'Synthetic payment fixture',
   cashAmount:100,chequeAmount:0,remarks:'Synthetic acceptance fixture'};
  const row={id,workspace_id:workspace,board_id:'264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',
   board_item_id:'99999999-9999-4999-8999-999999999991',document_type:type,document_number:number,
   revision:1,workflow_state:'draft',created_at:stamp,updated_at:stamp,archived_at:null,content};
  let html=renderTradeLinkSavedDocumentOutput(row,workspace,id,{creatorName:'Synthetic PDF QA'});
  const logo=html.match(/src="(file:[^"]+)"/)?.[1];assert.ok(logo,type+' official logo');
  html=html.replace(logo,'data:image/png;base64,'+(await readFile(fileURLToPath(logo))).toString('base64'));
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  await page.setContent('<!doctype html><html><head><meta charset="utf-8"><style>'+css+
   '</style></head><body><section id="tradelink-saved-print"><div class="tl-print-shell">'+html+
   '</div></section></body></html>');
  await page.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  const selector=type==='payment'?'.tl-official-payment-particulars p':
   '.tl-official-items tbody tr:first-child td:nth-child(2)';
  const description=page.locator(selector);
  assert.equal(await description.count(),1,type+' text node');
  if(type!=='payment')assert.ok((await page.locator('.tl-official-items tbody tr:first-child').getAttribute('class')||'').includes('tl-official-long-description'),type+' long row is splittable');
  assert.equal(await description.textContent(),longDescription,type+' full text and paragraphs');
  assert.equal(await description.evaluate(el=>getComputedStyle(el).overflowWrap),'anywhere',type+' wrapping');
  await page.emulateMedia({media:'print'});
  const file=output+'/'+type+'.pdf';
  await page.pdf({path:file,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
  expected.push({file,type,expectedText:longDescription});
  console.log('PRINTED',type,'characters',longDescription.length);
  await page.close();
 }
 const type='packing',number='PDF-CAPACITY-UNBROKEN';
 const content={documentType:type,documentNumber:number,vendorId:profile,templateId,
  customerName:'Synthetic PDF capacity client',currency:'PHP',vatType:'12',
  items:[{id:'line-1',kind:'item',description:unbroken,quantity:1,unit:'unit',unitPrice:1}],
  terms:'Synthetic terms'};
 const row={id,workspace_id:workspace,board_id:'264ca40d-6e4a-4e4f-97e6-3bd77c97cd88',
  board_item_id:'99999999-9999-4999-8999-999999999991',document_type:type,document_number:number,
  revision:1,workflow_state:'draft',created_at:stamp,updated_at:stamp,archived_at:null,content};
 let html=renderTradeLinkSavedDocumentOutput(row,workspace,id,{creatorName:'Synthetic PDF QA'});
 const logo=html.match(/src="(file:[^"]+)"/)?.[1];assert.ok(logo);
 html=html.replace(logo,'data:image/png;base64,'+(await readFile(fileURLToPath(logo))).toString('base64'));
 const page=await browser.newPage({viewport:{width:1200,height:900}});
 await page.setContent('<!doctype html><html><head><meta charset="utf-8"><style>'+css+
  '</style></head><body><section id="tradelink-saved-print"><div class="tl-print-shell">'+html+
  '</div></section></body></html>');
 await page.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
 const description=page.locator('.tl-official-items tbody tr:first-child td:nth-child(2)');
 assert.equal(await description.textContent(),unbroken,'unbroken text preserved in preview');
 assert.ok((await page.locator('.tl-official-items tbody tr:first-child').getAttribute('class')||'').includes('tl-official-long-description'),'unbroken long row is splittable');
 assert.equal(await description.evaluate(el=>getComputedStyle(el).overflowWrap),'anywhere');
 await page.emulateMedia({media:'print'});
 const file=output+'/packing-unbroken.pdf';
 await page.pdf({path:file,preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
 expected.push({file,type:'packing-unbroken',expectedText:unbroken});
 await page.close();
}finally{await browser.close()}
await writeFile(output+'/expected.json',JSON.stringify(expected));
console.log('PASS: seven actual PDFs generated; six modules and unbroken text covered');
