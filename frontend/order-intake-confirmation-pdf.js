import pdfMake from './vendor/frt-pdf-engine.js';

const ink='#1e293b',blue='#2563eb',muted='#64748b',pale='#f7f8fa';
const symbols={PHP:'₱',USD:'US$',EUR:'€',GBP:'£',JPY:'¥',SGD:'S$',AUD:'A$',CAD:'C$'};
const dateFormat=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'});
function displayDate(value){
 if(!value)return 'Not recorded';
 const iso=String(value).slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return 'Not recorded';
 const date=new Date(iso+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso?dateFormat.format(date):'Not recorded';
}
// Preserve decimal precision: formatting does not convert to floating-point.
function displayMoney(value,currency){
 const [whole,fraction='']=String(value).split('.');
 return (symbols[currency]||currency+' ')+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+fraction.padEnd(2,'0');
}
const section=text=>({text,bold:true,fontSize:14,color:ink,margin:[0,34,0,12]});
const rule=color=>({canvas:[{type:'line',x1:0,y1:0,x2:495.28,y2:0,lineWidth:color===blue?1.5:0.65,lineColor:color}]});
const cell=(value,alignment='left',extra={})=>({text:String(value),alignment,fontSize:9,...extra});
const moneyCell=(value,currency,bold=false)=>{const text=displayMoney(value,currency);return cell(text,'right',{bold,fontSize:text.length>16?7:9});};
function panel(label,value,color=ink,fontSize=14){
 return {stack:[{text:label,color:muted,fontSize:10,margin:[0,0,0,3]},{text:value,color,bold:true,fontSize}],margin:[10,8,10,10]};
}
function detail(label,value,highlight=false){
 return [{text:label,bold:true},{text:String(value),alignment:'right',...(highlight?{color:blue,bold:true}:{})}];
}
// Retain every nonblank clause, using paragraph spacing rather than empty text rows.
function termParagraphs(value){
 const lines=String(value).split(/\r?\n/).filter(line=>line.trim());
 function paragraph(line){
  const numbered=/^\s*(\d+\.)\s+(.*)$/.exec(line);
  const nested=/^\s*\([a-z]\)\s+/.test(line);
  const body=numbered?numbered[2]:line;
  const lead=/^([^:]{1,70}:)(.*)$/.exec(body);
  const text={text:lead?[{text:lead[1],bold:true},lead[2]]:body,fontSize:9,lineHeight:1.35};
  if(numbered)return {columns:[{text:numbered[1],width:13,fontSize:10}, {...text,width:'*'}],columnGap:0,margin:[15,0,0,6]};
  return {...text,margin:[nested?28:15,0,0,5]};
 }
 const paragraphs=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i],next=lines[i+1];
  // Keep short standalone headings with their first subordinate clause.
  // Longer clauses remain splittable so user-supplied text cannot overfill a page.
  if(/^\s*\d+\.\s+[^:]{1,70}:\s*$/.test(line)&&next&&/^\s*\([a-z]\)\s+/.test(next)&&next.length<=600){
   paragraphs.push({unbreakable:true,stack:[paragraph(line),paragraph(next)]});
   i++;
  }else paragraphs.push(paragraph(line));
 }
 return paragraphs;
}

export function confirmationDefinition(doc,logo,generatedAt=new Date()){
 const e=doc.entity,money=value=>displayMoney(value,doc.currency);
 const received=displayDate(doc.dateReceived),delivery=displayDate(doc.deliveryDate);
 const generatedDate=new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Manila'}).format(generatedAt);
 const vatLabel=doc.vatClassification==='VATable'?doc.vatRate+'% (VAT)':doc.vatRate+'% ('+doc.vatClassification+')';
 const quotation=doc.quotation?{text:doc.quotation,bold:true,color:blue}:{text:'Not specified',color:muted};
 const headings=['Description','Qty','Unit','Unit Price','Total','Delivery Date'];
 // The supplied WASS reference has a text-only letterhead. Retain existing logos for the other configured issuers.
 const showLogo=Boolean(logo&&e.id!=='watchdog-sales');
 const grid={hLineWidth:()=>0.5,vLineWidth:()=>0.5,hLineColor:()=>'#dce2ea',vLineColor:()=>'#dce2ea',paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>6,paddingBottom:()=>6};
 const detailsLayout={hLineWidth:()=>0.7,vLineWidth:()=>0,hLineColor:()=>'#222222',paddingLeft:()=>5,paddingRight:()=>5,paddingTop:()=>6,paddingBottom:()=>6};
 return {pageSize:'A4',pageMargins:[50,80,50,45],defaultStyle:{fontSize:10,lineHeight:1.2},
  info:{title:'Purchase Order Confirmation '+doc.poNumber,author:e.name,subject:'PO '+doc.poNumber+' · Revision '+doc.revision},
  header:()=>({margin:[50,30,50,0],stack:[rule(blue),{columns:[
   ...(showLogo?[{image:logo,fit:[34,24],width:38}]:[]),
   {text:e.name,bold:true,fontSize:showLogo?14:18,color:ink,width:'*'},
   {text:'TIN: '+e.tin,color:blue,bold:true,fontSize:10,width:120,alignment:'right'}
  ],columnGap:5,margin:[0,8,0,0]}]}),
  footer:(page,pages)=>({margin:[50,8,50,0],stack:[rule('#dce2ea'),{columns:[
   {text:[e.phone,' | ',e.email,' | ',e.website],fontSize:8,color:muted,width:'*'},
   {text:'Page '+page+' of '+pages,alignment:'right',fontSize:8,color:'#94a3af',width:65}
  ],margin:[0,8,0,0]}]}),
  content:[
   {text:'PURCHASE ORDER CONFIRMATION',fontSize:24,bold:true,color:ink,alignment:'center',margin:[0,0,0,26]},
   {table:{widths:['*','*'],body:[
    [panel('PO Number',doc.poNumber,blue,16),panel('Date Received',received)],
    [panel('Status',doc.status||'Not recorded','#059669'),panel('Delivery Date',delivery,'#dc2626')]
   ]},layout:{hLineWidth:()=>0,vLineWidth:i=>i===1?0.8:0,fillColor:()=>pale,paddingLeft:()=>5,paddingRight:()=>5},margin:[0,0,0,24]},
   {text:'Dear Valued Customer,',fontSize:12,bold:true,margin:[0,0,0,10]},
   {text:['We are pleased to confirm your purchase order ',doc.poNumber,'. This confirmation letter acknowledges your order and confirms our agreement to supply the items as per the terms outlined in our quotation reference: ',quotation,'.'],fontSize:11,lineHeight:1.5},
   section('ITEMS / SERVICES'),
   {table:{headerRows:1,keepWithHeaderRows:1,dontBreakRows:true,widths:['*',26,30,58,66,72],body:[
    headings.map((h,i)=>cell(h,i===0?'left':i===3||i===4?'right':'center',{bold:true,fontSize:10,fillColor:'#eef2f7'})),
    ...doc.items.map(item=>[cell(item.description),cell(item.quantity,'center'),cell(item.unit,'center'),moneyCell(item.unitPrice,doc.currency),moneyCell(item.amount,doc.currency,true),cell(displayDate(item.deliveryDate||doc.deliveryDate),'center')]),
    [{text:'',colSpan:3,border:[false,false,false,false]},{},{},cell('Subtotal:','right',{bold:true,fillColor:pale,border:[false,false,false,false]}),{...moneyCell(doc.total,doc.currency,true),color:blue,fillColor:pale,border:[false,false,false,false]},{text:'',border:[false,false,false,false]}]
   ]},layout:grid},
   section('ORDER DETAILS'),
   {table:{widths:['*','*'],dontBreakRows:true,body:[
    detail('Vendor Company',e.name),
    detail('Industry Type',doc.industry||'Not recorded'),
    detail('Currency',doc.currency+' ('+(symbols[doc.currency]||doc.currency)+')'),
    detail('VAT Classification',vatLabel,true),
    detail('Total Amount (VAT '+doc.vatRate+'% Inclusive)',money(doc.total),true),
    detail('Amount (VAT Exclusive)',money(doc.vatExclusiveAmount)),
    detail('VAT Amount ('+doc.vatRate+'%)',money(doc.vatAmount))
   ]},layout:{...detailsLayout,hLineWidth:i=>i===0?0:0.7}},
   // The dates and retained client/PO metadata must not split across pages.
   {unbreakable:true,stack:[{table:{widths:['*','*'],dontBreakRows:true,body:[
    detail('Date Received',received),
    detail('Expected Delivery Date',delivery),
    detail('Client',doc.client),
    detail('PO Date',displayDate(doc.poDate))
   ]},layout:detailsLayout}],margin:[0,8,0,0]},
   section('TERMS & CONDITIONS'),
   {text:['This order is subject to the payment terms and warranty terms as specified in quotation reference ',quotation,', including:'],fontSize:11,lineHeight:1.5,margin:[0,0,0,16]},
   {text:'Payment Terms:',bold:true,fontSize:11,margin:[0,0,0,5]},
   {text:doc.payment,fontSize:10,lineHeight:1.35,margin:[15,0,0,16]},
   {text:'Warranty Terms:',bold:true,fontSize:11,margin:[0,0,0,5]},
   ...termParagraphs(doc.warranty),
   {text:'We appreciate your business and look forward to serving you. Should you have any questions or require further clarification, please do not hesitate to contact us.',fontSize:11,lineHeight:1.5,margin:[0,22,0,12]},
   {unbreakable:true,stack:[
    {text:'Best Regards,',fontSize:11,margin:[0,0,0,24]},
    {columns:[
     {stack:[{text:'Designated signatory',color:blue,italics:true,fontSize:9},{text:doc.signatory,bold:true,fontSize:12},...(doc.signatoryTitle?[{text:doc.signatoryTitle,fontSize:10}]:[]),{text:e.name,color:muted,fontSize:9}]},
     {stack:[{text:'Date generated',bold:true,fontSize:10},{text:generatedDate,fontSize:10}]}
    ],columnGap:20},
    {text:'Designated signatory — signature not applied. PDF generation does not constitute signature or approval.',color:muted,fontSize:8,italics:true,alignment:'center',margin:[0,14,0,14]},
    rule('#dce2ea'),
    {text:'CONFIDENTIAL: This document contains proprietary information and is intended solely for the use of the individual or entity to whom it is addressed.',color:'#94a3b8',fontSize:8,italics:true,alignment:'center',margin:[0,8,0,0]}
   ]}
  ]};
}
export async function createConfirmationPdf(doc,logo){
 return pdfMake.createPdf(confirmationDefinition(doc,logo)).getBlob();
}
export const confirmationFilename=doc=>'PO-Confirmation-'+doc.poNumber.replace(/[^A-Za-z0-9_-]/g,'-').slice(0,100)+'.pdf';
export async function loadConfirmationLogo(entity){
 const url=new URL('./assets/tradelink/'+entity.logoAsset,import.meta.url);
 const res=await fetch(url);if(!res.ok)throw Error('Company logo could not be loaded.');
 const blob=await res.blob();
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Company logo could not be read.'));reader.readAsDataURL(blob);});
}
export async function confirmationDigest(blob){
 const bytes=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
