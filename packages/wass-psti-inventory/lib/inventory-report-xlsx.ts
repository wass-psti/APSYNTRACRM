import {strToU8,zipSync} from "fflate";
import {reportDefinitions,type ReportKind,type ReportQuery,type ReportRow} from "./inventory-reports.ts";

function xmlText(value:string):string{
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"\uFFFD")
    .replace(/&/g,"&amp;")
    .replace(/</g,"&lt;")
    .replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;")
    .replace(/'/g,"&apos;");
}
function columnName(index:number):string{
  let value=index+1,result="";
  while(value>0){
    const remainder=(value-1)%26;
    result=String.fromCharCode(65+remainder)+result;
    value=Math.floor((value-1)/26);
  }
  return result;
}
function cell(reference:string,value:string,style:number):string{
  return "<c r=\""+reference+"\" s=\""+style+"\" t=\"inlineStr\"><is><t xml:space=\"preserve\">"+
    xmlText(value)+"</t></is></c>";
}
function row(number:number,values:string[],style:number,height?:number):string{
  const heightAttribute=height?" ht=\""+height+"\" customHeight=\"1\"":"";
  const cells=values.map((value,index)=>cell(columnName(index)+(number),value,style)).join("");
  return "<row r=\""+number+"\""+heightAttribute+">"+cells+"</row>";
}

export function reportXlsx(query:ReportQuery,records:ReportRow[]):Uint8Array{
  const definition=reportDefinitions[query.kind as ReportKind];
  if(records.length>10000)throw Error("Report exceeds the 10,000-row export limit.");
  if(records.some(record=>record.cells.length!==definition.columns.length))throw Error("Report row does not match the selected report definition.");
  if(query.company!=="ALL"&&records.some(record=>record.company!==query.company&&!(query.kind==="transfers"&&record.counterparty===query.company)))throw Error("Report rows do not match the selected company.");

  const columns=definition.columns;
  const lastColumn=columnName(columns.length-1);
  const lastRow=records.length+5;
  const period=query.from&&query.through?query.from+" through "+query.through:
    query.from?"From "+query.from:query.through?"Through "+query.through:"All dates";
  const title=definition.title;
  const scope="Company: "+query.company+" | Period: "+period+" | Rows: "+records.length;
  const note=definition.note+" Exact decimal values are stored as text to preserve precision. This is a live report export, not a transactionally frozen snapshot.";
  const widths=columns.map((header,index)=>{
    const longest=records.reduce((maximum,record)=>Math.max(maximum,(record.cells[index]??"").length),header.length);
    return Math.min(44,Math.max(12,Math.ceil(longest*1.1+2)));
  });
  const columnXml=widths.map((width,index)=>{
    const column=index+1;
    return "<col min=\""+column+"\" max=\""+column+"\" width=\""+width+"\" customWidth=\"1\"/>";
  }).join("");
  const dataRows=records.map((record,index)=>row(index+6,record.cells,0)).join("");
  const sheetXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>'+
    '<dimension ref="A1:'+lastColumn+lastRow+'"/>'+
    '<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A6" sqref="A6"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="18"/><cols>'+columnXml+'</cols><sheetData>'+
    row(1,[title],2,28)+row(2,[scope],3,20)+row(3,[note],3,34)+'<row r="4"/>'+
    row(5,Array.from(columns),1,24)+dataRows+
    '</sheetData><autoFilter ref="A5:'+lastColumn+lastRow+'"/>'+
    '<mergeCells count="3"><mergeCell ref="A1:'+lastColumn+'1"/><mergeCell ref="A2:'+lastColumn+'2"/><mergeCell ref="A3:'+lastColumn+'3"/></mergeCells>'+
    '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'+
    '<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>'+
    '</worksheet>';
  const stylesXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><name val="Calibri"/></font><font><i/><color rgb="FF444444"/><sz val="10"/><name val="Calibri"/></font></fonts>'+
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFB4C6E7"/></bottom><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const workbookXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="'+xmlText(title.slice(0,31))+'" sheetId="1" r:id="rId1"/></sheets></workbook>';
  const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rootRelationships='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const workbookRelationships='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  return zipSync({
    "[Content_Types].xml":strToU8(contentTypes),
    "_rels/.rels":strToU8(rootRelationships),
    "xl/workbook.xml":strToU8(workbookXml),
    "xl/_rels/workbook.xml.rels":strToU8(workbookRelationships),
    "xl/styles.xml":strToU8(stylesXml),
    "xl/worksheets/sheet1.xml":strToU8(sheetXml)
  },{level:6});
}
