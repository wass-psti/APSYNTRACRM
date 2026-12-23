// Operational report schemas shared by the native adapter and UI.
export const reportDefinitions = {
  stock:{title:"Stock on hand",columns:["SKU","Item","Company","Location","Unit","On hand","Reserved","Available"],numeric:[5,6,7],dates:"none",note:"Current active items, one row per recorded location."},
  movements:{title:"Stock movement ledger",columns:["Movement","Time (PHT)","Company","SKU","Item","Location","Unit","Kind","Delta","Before","After","Reason","Reference"],numeric:[0,8,9,10],dates:"range",note:"Includes archived items. Dates use Philippine time."},
  purchases:{title:"Purchase and receiving register",columns:["Purchase","Company","Supplier","Status","Order date","Expected delivery","SKU","Item","Location","Unit","Ordered","Received","Outstanding","Closed quantity","Unit price","Currency"],numeric:[10,11,12,13,14],dates:"none",note:"Current purchase-line state; original order prices are not inventory valuation."},
  receipts:{title:"Delivery receipt history",columns:["Purchase","Delivery reference","Received at (PHT)","Company","Supplier","SKU","Item","Location","Unit","Received","Order unit price","Currency"],numeric:[9,10],dates:"none",note:"One row per posted delivery receipt. Unit price and currency are immutable receipt-time snapshots; legacy receipts without a snapshot are marked Not captured. No FX conversion or weighted-average valuation is implied."},
  transfers:{title:"Intercompany transfers",columns:["Document ID","Line ID","Source","Destination","Source SKU","Destination SKU","Source location","Destination location","Status","Unit","Ordered","Received","In transit"],numeric:[10,11,12],dates:"none",note:"Includes inbound and outbound transfers for the selected company; one row per line."},
  requisitions:{title:"Department requisitions and returns",columns:["Document ID","Line ID","Company","SKU","Location","Department","Status","Unit","Requested","Issued","Returned","Unreturned"],numeric:[8,9,10,11],dates:"none",note:"One row per requisition line. Unreturned quantity is not an expense valuation."},
  historical:{title:"Historical stock quantity",columns:["Company","SKU","Item","Location","Movement unit","Quantity","Last movement (PHT)"],numeric:[5],dates:"through",note:"Reconstructs physical quantity through the selected date from the immutable movement ledger. Labels are current; no historical reservations, receipt-age or cost assumptions."},
  activity:{title:"Monthly movement activity",columns:["Month","Company","Receipt events","Issue events","Adjustment events"],numeric:[2,3,4],dates:"range",note:"Event counts, not summed quantities of incompatible units."},
  categories:{title:"Active items by category",columns:["Company","Category","Active SKUs"],numeric:[2],dates:"none",note:"Count of active item identities, not inventory value."},
  stocktakes:{title:"Physical count reconciliation",columns:["Count time (PHT)","Company","SKU","Item","Location","Unit","Observed","Counted","Adjustment","Reason","Movement ID"],numeric:[6,7,8],dates:"none",note:"Immutable count evidence, including zero-difference counts. Adjustments use the certified stock ledger."},
  replenishment:{title:"Minimum-stock replenishment",columns:["Company","SKU","Item","Unit","Minimum","Available","Confirmed purchase incoming","Transfer incoming","Projected available","Reorder point","Maximum","Suggested replenishment","Minimum shortfall","Policy status"],numeric:[4,5,6,7,8,12],dates:"none",note:"Company/item-level projection = available + confirmed purchase incoming + dispatched inbound transfers. Valid reorder/maximum policies suggest replenishment to maximum when projected stock is at or below reorder point. Suggestions never create purchase orders."},
} as const;
export type ReportKind=keyof typeof reportDefinitions;
export type ReportRow={key:string;company:"WASS"|"PSTI";counterparty:"WASS"|"PSTI"|null;cells:string[]};
export type ReportPage={records:ReportRow[];nextCursor:string|null};
export type ReportQuery={kind:ReportKind;company:"WASS"|"PSTI"|"ALL";from:string|null;through:string|null};
export function reportCsv(kind:ReportKind,rows:ReportRow[]){
  const d=reportDefinitions[kind];
  const cell=(s:string,numeric:boolean)=>{
    // Preserve exact numeric strings without exposing spreadsheet formulas.
    const safe=numeric&&/^-?\d+(?:\.\d+)?$/.test(s)?s:/^[\s]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s)?"'"+s:s;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return [d.columns.map(x=>cell(x,false)).join(","),...rows.map(r=>r.cells.map((x,i)=>cell(x,((d.numeric as readonly number[]).includes(i)||(kind==="replenishment"&&[9,10,11].includes(i))))).join(","))].join("\r\n");
}

export type OperationalSummary={
  asOf:string;months:{month:string;received:number;issued:number;adjusted:number}[];
  categories:{id:string;label:string;count:number}[];
  frequency:{none:number;occasional:number;frequent:number};activeCount:number;
};
