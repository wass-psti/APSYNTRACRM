import {tradeLinkDisplayRevision} from './revision-display.js';
// Reference quotation layouts: print-only presentation of an already verified revision.
import {isQuotationApprovalPolicy,quotationApprovalStageLabel,validQuotationApprovalProjection} from './quotation-approval-projection.js';
import {renderTradeLinkDescription} from './rich-description.js';
import {calculateTradeLinkAmounts,formatTradeLinkAmount} from '../tradelink-finance.js';
import {GM_SALES_EXEMPT_POLICY,GM_CREATOR_APPROVAL_FREE_POLICY,DSENAGAN_MANAGEMENT_SINGLE_POLICY} from './approval-policy.js?v=cp-tl-account-approval-01-20261202-01';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const display=value=>value==null||value===''?'—':escape(value);
const hasText=value=>value!=null&&String(value).trim()!=='';
const money=(n,currency)=>currency==='PHP'?'₱'+formatTradeLinkAmount(n):formatTradeLinkAmount(n)+' '+escape(currency);
const label=(name,value)=>'<p><b>'+escape(name)+':</b> '+display(value)+'</p>';
const stamp=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-US',{
 timeZone:'Asia/Manila',month:'2-digit',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:true
}).format(new Date(value)):'';
const date=value=>value&&Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-US',{
 timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric'
}).format(new Date(value)):display(value);
const profiles={
 'watchdog-sales':{phone:'+63 917 7073079',logo:'watchdog-sales-quotation.png'},
 'watchdog-opc':{phone:'+63 917 7073079',logo:'watchdog-opc-quotation.png'},
 'plc-systems':{phone:'+639171118818',logo:'plc-systems-quotation.png'}
};
const vatLabels={'12':'12%',zero:'0% - Zero Rated',exempt:'0% - Tax Exempt','15_tkm':'15% TKM','15_ksa':'15% KSA'};

function itemTable(items,currency){
 let n=0;
 return '<section class="tl-official-items"><table><colgroup><col class="tl-quote-col-number"><col class="tl-quote-col-description"><col class="tl-quote-col-quantity"><col class="tl-quote-col-price"><col class="tl-quote-col-price"></colgroup><thead><tr><th>#</th><th>MATERIAL DESCRIPTION</th><th>QTY</th><th>UNIT PRICE</th><th>TOTAL</th></tr></thead><tbody>'+
 items.map(item=>item.kind==='note'?'<tr class="tl-official-note-row'+(typeof item.description==='string'&&item.description.length>2000?' tl-official-long-description':'')+'"><td></td><td colspan="4">'+(renderTradeLinkDescription(item.description)||'—')+'</td></tr>':
 '<tr'+(typeof item.description==='string'&&item.description.length>2000?' class="tl-official-long-description"':'')+'><td class="tl-official-number">'+(++n)+'</td><td>'+(renderTradeLinkDescription(item.description)||'—')+'</td><td class="tl-official-number">'+display(item.quantity)+'</td><td class="tl-official-money">'+money(item.unitPrice,currency)+'</td><td class="tl-official-money">'+money(item.quantity*item.unitPrice,currency)+'</td></tr>').join('')+'</tbody></table></section>';
}
function totals(data,currency){
 const t=calculateTradeLinkAmounts(data);
 const discountLabel=data.discountType==='percentage'&&Number(data.discountValue)>0?
  'Discount ('+data.discountValue+'%)':'Discount';
 const pair=(name,n,c=currency)=>'<div><dt>'+escape(name)+':</dt><dd>'+money(n,c)+'</dd></div>';
 const textPair=(name,value)=>'<div><dt>'+escape(name)+':</dt><dd>'+display(value)+'</dd></div>';
 const vatLabel=vatLabels[data.vatType]||data.vatType||'—';
 return '<section class="tl-official-totals tl-quote-financial-summary"><dl>'+
  pair('Subtotal',t.subtotal)+pair(discountLabel,-t.discount)+
  pair('After discount',t.taxable)+textPair('VAT / tax classification',vatLabel)+
  pair('VAT ('+vatLabel+')',t.vat)+
  '<div class="tl-official-grand"><dt>TOTAL:</dt><dd>'+money(t.total,currency)+'</dd></div>'+
  (currency!=='PHP'&&data.exchangeRate>0?
   pair('PHP equivalent · saved exchange rate',t.phpEquivalent,'PHP'):'')+
  '</dl></section>';
}
function approval(row,data,creatorName){
 if(isQuotationApprovalPolicy(row.approval_policy)){
  const plan=row.quotationApproval;
  if(!validQuotationApprovalProjection(plan,row.approval_policy,row.revision)||(row.workflow_state==='approved'&&!plan.complete))throw new Error('Signed quotation approval evidence is unavailable.');
  const approved=row.workflow_state==='approved'&&plan.complete;
  return '<section class="tl-quote-approval" aria-label="Workflow assignments / recorded responsibility">'+
   '<div class="tl-quote-approval-summary"><div class="tl-official-approval-stamp '+(approved?'is-approved':'is-not-approved')+'"><strong>'+(approved?'APPROVED':'NOT APPROVED')+'</strong></div>'+
   '<div class="tl-quote-created-by"><h3>CREATED BY:</h3><strong>'+display(creatorName||'Recorded creator (name unavailable)')+'</strong><p>'+display(stamp(row.created_at))+'</p></div></div>'+
   '<div class="tl-quote-responsibility"><h3>WORKFLOW ASSIGNMENTS / RECORDED RESPONSIBILITY</h3>'+
   (plan.assignments.length?plan.assignments.map(a=>'<div class="tl-quote-stage"><h3>'+escape(quotationApprovalStageLabel(a.stage))+'</h3><strong>'+display(a.assignedName)+'</strong><p class="'+(a.recordedAt?'tl-quote-reviewed':'')+'">'+(a.recordedAt?'Recorded approval on '+escape(stamp(a.recordedAt)):'No recorded approval')+'</p></div>').join(''):
    '<div class="tl-quote-stage tl-quote-stage-authority"><strong>Approval exempt</strong><p>Creator has approval authority for this revision.</p></div>')+
   '</div><p class="tl-quote-print-proof">Electronic PDF approval and issuance have NOT been verified.</p></section>';
 }
 const approved=row.workflow_state==='approved';
 const exempt=row.approval_policy===GM_SALES_EXEMPT_POLICY;
 const approvalFree=row.approval_policy===GM_CREATOR_APPROVAL_FREE_POLICY;
 const singleManagement=row.approval_policy===DSENAGAN_MANAGEMENT_SINGLE_POLICY;
 const stage=(title,identity,at)=>'<div class="tl-quote-stage"><h3>'+title+
  '</h3><strong>'+display(identity)+'</strong><p class="'+
  (stamp(at)?'tl-quote-reviewed':'')+'">'+
  (stamp(at)?'Recorded validation on '+escape(stamp(at)):'No recorded validation')+
  '</p></div>';
 const authorityStage=(title,explanation)=>'<div class="tl-quote-stage tl-quote-stage-authority"><h3>'+title+
  '</h3><strong>Not Applicable</strong><p>'+explanation+'</p></div>';
 const status=approved?'APPROVED':'NOT APPROVED';
 const statusDetails=approved?'':' · This print view does not approve the document.';
 return '<section class="tl-quote-approval'+(approvalFree?' is-creator-authority':'')+'" aria-label="Workflow assignments / recorded responsibility">'+
  '<div class="tl-quote-approval-summary">'+
   '<div class="tl-official-approval-stamp '+(approved?'is-approved':'is-not-approved')+'">'+
    '<strong>'+status+'</strong>'+(statusDetails?'<span>'+statusDetails+'</span>':'')+'</div>'+
   '<div class="tl-quote-created-by"><h3>CREATED BY:</h3><strong>'+
    display(creatorName||'Recorded creator (name unavailable)')+'</strong><p>'+
    display(stamp(row.created_at))+'</p></div>'+
  '</div>'+
  '<div class="tl-quote-responsibility'+(approvalFree?' is-creator-authority':'')+'"><h3>WORKFLOW ASSIGNMENTS / RECORDED RESPONSIBILITY</h3>'+
   (approvalFree?authorityStage('REVIEWED BY:','Creator has approval authority'):
    singleManagement?authorityStage('REVIEWED BY:','Sales Supervisor approval is not required for this creator'):
    exempt?'<div class="tl-quote-stage"><h3>REVIEWED BY:</h3><strong>Not Applicable</strong>'+
     '<p>Sales Supervisor approval — Exempted</p></div>':
     stage('REVIEWED BY:',data.verifiedByEmail||data.verifiedBy,row.primary_reviewed_at))+
   (approvalFree?authorityStage('APPROVED BY:','Creator has final approval authority'):
    stage('APPROVED BY:',data.approvedByEmail||data.approvedBy,row.secondary_reviewed_at))+
  '</div>'+
  '<p class="tl-quote-print-proof">Electronic PDF approval and issuance have NOT been verified.</p>'+
 '</section>';
}

function termsBlock(terms,company){
 const lines=String(terms||'').replace(/\r/g,'').split('\n');
 const heading=lines.find(x=>x.trim());
 const body=lines.filter(x=>x.trim()&&!(x===heading&&/^(QUOTATION TERMS AND CONDITIONS|Standard Terms & Conditions of Sale)$/i.test(x.trim()))).map(line=>/^\d+\.\s+/.test(line.trim())||/^[A-Z &]+$/.test(line.trim())?
 '<h3>'+escape(line)+'</h3>':'<p>'+escape(line)+'</p>').join('');
 return (body?'<section class="tl-quote-terms"><h2>Standard Terms &amp; Conditions of Sale</h2>'+body+'</section>':'')+
 '<section class="tl-quote-acceptance"><div><b>Accepted by: (Client)</b><div class="tl-quote-sign-line"></div><span>(Printed Name &amp; Signature)</span></div><div><b>Date:</b><div class="tl-quote-sign-line"></div></div></section>'+
 '<footer class="tl-official-footer">Thank you for considering '+escape(company.name)+'. We are excited to bring this solution to life.</footer>';
}
export function renderTradeLinkQuotationPrint({row,company,template,currency,terms,legacyDefaulted,creatorName,profileVersion='legacy',snapshotSource='legacy-static'}){
 const d=row.content;
 const logoAsset=company.quotationLogoAsset||profiles[company.id]?.logo;
 if(!logoAsset)throw new Error('Immutable quotation logo is unavailable.');
 const logo=new URL('../assets/tradelink/'+logoAsset,import.meta.url).href;
 const phone=company.quotationPhone||profiles[company.id]?.phone||company.phone;
 const workflow=row.workflow_state==='approved'?'APPROVED':
  String(row.workflow_state||'NOT APPROVED').replaceAll('-',' ').toUpperCase();
 const commercialRow=(name,value)=>'<div><dt>'+escape(name)+':</dt><dd>'+display(value)+'</dd></div>';
 const commercialRows=[
  commercialRow('Reference',d.referenceNumber),
  commercialRow('Payment Terms',d.paymentTerms),
  commercialRow('Validity',d.validity),
  commercialRow('Delivery',d.deliveryCommitment),
  ...(d.quoteStatus?[commercialRow('Commercial status',d.quoteStatus)]:[]),
  commercialRow('Currency',currency)
 ].join('');
 const clientFields=[
  ['Contact Person',d.customerContact],['Email',d.customerEmail],
  ['Phone',d.customerPhone],['TIN',d.customerTin]
 ].filter(([,value])=>hasText(value));
 const client='<div class="tl-quote-client"><h3>CLIENT:</h3><strong>'+
  display(d.customerName)+'</strong>'+
  (hasText(d.customerAddress)?'<p class="tl-quote-client-address">'+
   display(d.customerAddress)+'</p>':'')+
  '<div class="tl-quote-client-contact">'+
  clientFields.map(([name,value])=>label(name,value)).join('')+
  '</div></div>';
 const commercial='<section class="tl-quote-commercial"><h3>COMMERCIAL DETAILS</h3><dl>'+
  commercialRows+'</dl></section>';
 return '<article class="tl-print-paper tl-official-paper tl-quote-paper tl-official-profile-'+
  escape(company.id)+'" data-tradelink-signed-output data-tradelink-template-version="'+
  escape(template.version)+'" data-tradelink-template-id="'+escape(template.id)+
  '" data-tradelink-company-profile="'+escape(company.id)+
  '" data-tradelink-profile-version="'+escape(profileVersion)+'"'+
  ' data-tradelink-render-snapshot-source="'+escape(snapshotSource)+'"'+
  ' data-tradelink-legacy-company-default="'+legacyDefaulted+'">'+
  '<header class="tl-quote-letterhead"><img class="tl-quote-logo" src="'+escape(logo)+
   '" alt="'+escape(company.name)+' logo"><div class="tl-quote-company"><h1>'+
   escape(company.name)+'</h1><p>'+escape(company.address)+'</p><p>Tel: '+
   escape(phone)+'</p><p>Email: '+escape(company.email)+
   '</p><p>Website: http://'+escape(company.website)+'</p><p>TIN: '+
   escape(company.tin)+'</p></div><div class="tl-quote-meta"><h2>QUOTATION</h2>'+
   label('No',row.document_number)+label('Rev',tradeLinkDisplayRevision(row.revision,row.created_at))+
   label('Date',date(d.date||row.created_at))+'</div></header>'+
  '<section class="tl-quote-workflow-line"><span>'+escape(workflow)+
   '</span><span>Revision '+escape(tradeLinkDisplayRevision(row.revision,row.created_at))+'</span></section>'+
  '<section class="tl-quote-parties">'+client+commercial+'</section>'+
  itemTable(d.items||[],currency)+totals(d,currency)+
  (d.remarks?'<section class="tl-quote-remarks"><h3>Additional notes</h3><p>'+
   display(d.remarks)+'</p></section>':'')+
  approval(row,d,creatorName)+termsBlock(terms,company)+'</article>';
}
