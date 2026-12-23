// Uses the same pinned ZIP implementation already present in the inventory exporter.
import {strToU8,zipSync} from "fflate";
import {customerQuote,quoteReference} from "./lead-quotes.js";
const xml=v=>String(v??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"\uFFFD").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const prolog='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function paragraph(value,bold=false,size=20){
 const runs=String(value??"").split(/\r\n|\r|\n/).map(v=>'<w:r><w:rPr>'+(bold?'<w:b/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(v)+'</w:t></w:r>').join('<w:r><w:br/></w:r>');
 return '<w:p><w:pPr><w:spacing w:after="100"/></w:pPr>'+runs+'</w:p>';
}
function row(values,header=false){
 return '<w:tr>'+(header?'<w:trPr><w:tblHeader/></w:trPr>':'')+values.map((v,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+[4500,900,900,1450,1450][i]+'" w:type="dxa"/>'+(header?'<w:shd w:fill="E2E8F0"/>':'')+'</w:tcPr>'+paragraph(v,header,18)+'</w:tc>').join('')+'</w:tr>';
}
export function quoteDocxBytes(record){
 const s=customerQuote(record.customerSnapshot),reference=quoteReference(record);
 const label=(k,v)=>paragraph(k,true,18)+paragraph(v);
 const rows=row(["Description","Qty","Unit","Unit price","Total"],true)+s.lines.map(x=>row([[x.description,x.partNo,x.note].filter(Boolean).join("\n"),x.quantity,x.unit,x.sellingUnitPrice,x.lineTotal])).join('');
 const table='<w:tbl><w:tblPr><w:tblW w:w="9200" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:color="CBD5E1"/></w:tblBorders></w:tblPr><w:tblGrid>'+[4500,900,900,1450,1450].map(n=>'<w:gridCol w:w="'+n+'"/>').join('')+'</w:tblGrid>'+rows+'</w:tbl>';
 const body=paragraph(s.letterheadName||"QUOTATION",true,36)+paragraph(s.letterheadAddress)+paragraph("QUOTATION "+reference+" · "+record.status,true,28)+
 label("Client",s.clientName)+label("Address",s.clientAddress)+label("Contact",s.contactName)+label("Project",s.leadName)+label("Valid through",s.validityDate)+label("Currency",s.currencyCode)+
 label("Design objectives",s.designObjectives)+label("Scope included",s.scopeIn)+label("Scope excluded",s.scopeOut)+table+
 paragraph("Subtotal: "+s.currencyCode+" "+s.totals.subtotal)+paragraph((s.taxName??"Tax")+" ("+s.taxRate+"%): "+s.totals.taxTotal)+paragraph("Grand total: "+s.currencyCode+" "+s.totals.grandTotal,true,26)+
 label("Payment terms",s.paymentTerms)+label("Delivery terms",s.deliveryTerms)+label("Exclusions",s.exclusions);
 const parts={
  "[Content_Types].xml":prolog+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  "_rels/.rels":prolog+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/document.xml":prolog+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>'
 };
 return zipSync(Object.fromEntries(Object.entries(parts).map(([name,value])=>[name,strToU8(value)])),{level:6});
}
export function createQuoteDocx(record){return new Blob([quoteDocxBytes(record)],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});}
