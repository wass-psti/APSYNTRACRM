/** A real OOXML workbook containing the signed, filtered column change rows.
 * Uses the project's existing fflate dependency, with all cells inline strings.
 */
import {strToU8,zipSync} from "fflate";
import {columnChanges,newestActivityFirst,recordedActivityValues,type ItemWorkspaceEvent} from "./board-item-activity-log.ts";

export const activityXlsxMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const xml = (value:string) => value
  // Preserve literal OOXML escape-looking values, then encode XML-invalid units.
  .replace(/_x[0-9a-f]{4}_/gi,match=>"_x005F_"+match.slice(1))
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,match=>"_x"+match.charCodeAt(0).toString(16).padStart(4,"0").toUpperCase()+"_")
  .replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;").replace(/'/g,"&apos;");

export function activityExportRows(events: ItemWorkspaceEvent[]): string[][] {
  return [
    ["Timestamp (source)","Person","Column","Change","Event ID","Previous value (JSON)","New value (JSON)","Value recording"],
    ...columnChanges(events).sort(newestActivityFirst).map(event => {
      const values=recordedActivityValues(event);
      return [event.createdAt,event.actorName,event.columnName ?? "",event.message || event.eventType,event.id,
        values?.before??"",values?.after??"",values?"Recorded":"Not recorded"];
    }),
  ];
}
export function activityWorkbook(events: ItemWorkspaceEvent[]): Uint8Array {
  const rows = activityExportRows(events);
  if (rows.length > 1048576) throw Error("The activity exceeds Excel's worksheet row limit.");
  if (rows.some(row=>row.some(value=>value.length>32767))) throw Error("An activity value exceeds Excel's cell character limit.");
  const sheetRows = rows.map((cells,index) => {
    const n = index+1;
    return '<row r="'+n+'">'+cells.map((value,c)=>
      '<c r="'+String.fromCharCode(65+c)+n+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>'
    ).join("")+'</row>';
  }).join("");
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const sheet = header+'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<cols><col min="1" max="1" width="32" customWidth="1"/><col min="2" max="3" width="24" customWidth="1"/><col min="4" max="4" width="44" customWidth="1"/><col min="5" max="5" width="24" customWidth="1"/><col min="6" max="7" width="42" customWidth="1"/><col min="8" max="8" width="20" customWidth="1"/></cols>'+
    '<sheetData>'+sheetRows+'</sheetData><autoFilter ref="A1:H'+rows.length+'"/></worksheet>';
  return zipSync({
    "[Content_Types].xml":strToU8(header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
    "_rels/.rels":strToU8(header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    "xl/workbook.xml":strToU8(header+'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Column changes" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    "xl/_rels/workbook.xml.rels":strToU8(header+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'),
    "xl/worksheets/sheet1.xml":strToU8(sheet),
  },{level:6});
}
