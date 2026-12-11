// Trusted official renderer, adapted from the already qualified CRM draft renderer.
// Rendering dependencies are injected to use the same pinned engines in CI and Edge.
function procurementModel(model,commercial){
 const headers=["Description","Part number","Quantity","Unit","Note","Supplier"];
 if(commercial)headers.push("Budget unit cost ("+model.currencyCode+")","Budget cost ("+model.currencyCode+")");
 const rows=model.rows.map(row=>{
  const cells=[{value:row.description},{value:row.partNo??""},{value:row.quantity,numeric:true},{value:row.unit},{value:row.note??""},{value:row.supplier??"Unassigned"}];
  if(commercial)cells.push({value:row.budgetUnitCost,numeric:true},{value:row.budgetCost,numeric:true});
  return cells;
 });
 return {reference:model.reference,headers,rows,summary:commercial?"Approved budget total: "+model.currencyCode+" "+model.budgetTotal:null};
}
function xml(value){
  // Escape data as XML text, never allow formula or markup interpolation.
  const valid=Array.from(value).filter(character=>{const code=character.codePointAt(0);return code===9||code===10||code===13||(code>=32&&code<=0xd7ff)||(code>=0xe000&&code<=0xfffd)||(code>=0x10000&&code<=0x10ffff);}).join("");
  return valid.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/\x27/g,"&apos;");
}
const spreadsheetNs="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relNs="http://schemas.openxmlformats.org/package/2006/relationships";
const officeRel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xlsx(model,zipSync,strToU8){
  const rows=[[{value:"Official procurement list — "+model.reference}],model.headers.map(value=>({value})),...model.rows,...(model.summary?[[{value:model.summary}]]:[])];
  const sheetRows=rows.map((row,index)=>'<row r="'+(index+1)+'">'+row.map((cell,col)=>{
    const address=String.fromCharCode(65+col)+(index+1);
    // Excel stores at most 15 significant digits. Preserve longer decimals as exact text.
    const numeric=cell.numeric&&/^\d+(?:\.\d+)?$/.test(cell.value)&&cell.value.replace(".","").replace(/^0+/,"").length<=15;
    return numeric?'<c r="'+address+'"><v>'+cell.value+'</v></c>':'<c r="'+address+'" t="inlineStr"><is><t xml:space="preserve">'+xml(cell.value)+'</t></is></c>';
  }).join("")+"</row>").join("");
  const entries={
    "[Content_Types].xml":declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":declaration+'<Relationships xmlns="'+relNs+'"><Relationship Id="rId1" Type="'+officeRel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":declaration+'<workbook xmlns="'+spreadsheetNs+'" xmlns:r="'+officeRel+'"><sheets><sheet name="Procurement" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":declaration+'<Relationships xmlns="'+relNs+'"><Relationship Id="rId1" Type="'+officeRel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":declaration+'<worksheet xmlns="'+spreadsheetNs+'"><cols>'+[36,20,12,12,40,25,...(model.headers.length===8?[24,24]:[])].map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join("")+'</cols><sheetData>'+sheetRows+'</sheetData></worksheet>'
  };
  return zipSync(Object.fromEntries(Object.entries(entries).map(([path,content])=>[path,strToU8(content)])));
}
async function pdf(model,pdfMake){
  const definition={
    pageSize:"A4",pageOrientation:"landscape",pageMargins:[30,34,30,34],
    defaultStyle:{font:"Roboto",fontSize:9,color:"#182738"},
    footer:(page,total)=>({text:"Page "+page+" / "+total,alignment:"center",fontSize:8,margin:[0,8,0,0]}),
    content:[
      {text:"PROCUREMENT LIST",fontSize:19,bold:true,margin:[0,0,0,8]},
      {text:model.reference,margin:[0,0,0,12]},
      {table:{headerRows:1,widths:model.headers.length===8?["*",65,38,35,"*",85,72,72]:["*",90,45,42,"*",110],
        body:[model.headers.map(text=>({text,bold:true,color:"white",fillColor:"#23496b"})),...model.rows.map(row=>row.map(cell=>({text:cell.value,alignment:cell.numeric?"right":"left"})))]},layout:"lightHorizontalLines"},
      ...(model.summary?[{text:model.summary,bold:true,alignment:"right",margin:[0,12,0,0]}]:[])
    ]
  };
  return pdfMake.createPdf(definition).getBlob();
}

export function createOfficialRenderer({pdfMake,zipSync,strToU8}){
 return async function render(model,variant,format){
  if(!["public","commercial"].includes(variant)||!["pdf","xlsx"].includes(format))throw Error("Invalid artifact variant or format.");
  if(!model||typeof model.reference!=="string"||!Array.isArray(model.rows)||!model.rows.length)throw Error("Invalid procurement source.");
  const content=procurementModel(model,variant==="commercial");
  const mimeType=format==="pdf"?"application/pdf":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const blob=format==="pdf"?await pdf(content,pdfMake):new Blob([xlsx(content,zipSync,strToU8)],{type:mimeType});
  if(blob.size<12||blob.size>5*1024*1024)throw Error("Official artifact exceeds supported size.");
  const reference=model.reference.replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,160);
  return {filename:reference+"-procurement-"+variant+"."+format,mimeType,bytes:new Uint8Array(await blob.arrayBuffer())};
 };
}
