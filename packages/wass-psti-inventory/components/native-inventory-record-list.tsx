import {memo} from "react";
import {Button} from "@/components/ui/button";
import {DataTable} from "@/components/ui/table";
import type {Item,StockOverview} from "@/lib/native-inventory";

export type InventoryListRow={item:Item;category:string;location:string;unit:string;searchFields:string[]};
type RowProps={row:InventoryListRow;stock:string;disabled:boolean;onOpen:(item:Item)=>void};

export function InventoryItemStatus({item}:{item:Item}){
  return <span className="status status-neutral">{item.archived_at?"Archived":"Active"}</span>;
}
export function inventoryStockText(row:StockOverview|undefined,hasMetrics:boolean){
  return row?row.on_hand+" on hand · "+row.reserved+" reserved · "+row.available+" available · "+row.inbound_in_transit+" inbound · "+row.outbound_in_transit+" outbound":hasMetrics?"Loading stock…":"Not yet available";
}
// Keep the mounted record content stable across unrelated parent updates.
const TableCells=memo(function TableCells({row:{item,category,location,unit},stock,disabled,onOpen}:RowProps){
  return <><td className="p-3"><p className="font-semibold">{item.name}</p><p className="text-xs text-muted-foreground">{item.sku}</p></td>
    <td className="p-3">{item.company_code} · {location}</td><td className="p-3">{category}</td><td className="p-3 text-sm">{stock}</td>
    <td className="p-3">{item.minimum_quantity} {unit}</td><td className="p-3"><InventoryItemStatus item={item}/></td>
    <td className="p-3"><Button variant="ghost" disabled={disabled} onClick={()=>onOpen(item)}>View</Button></td></>;
});
const TableRow=memo(function TableRow(props:RowProps){
  return <tr className="border-b border-border"><TableCells {...props}/></tr>;
});
const CardContents=memo(function CardContents({row:{item,category,location,unit},stock,disabled,onOpen}:RowProps){
  return <><div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-muted-foreground">{item.sku}</p><h3 className="mt-1 font-semibold">{item.name}</h3></div><InventoryItemStatus item={item}/></div>
    <p className="mt-2 text-sm text-muted-foreground">{item.company_code} · {location}</p><p className="text-xs text-muted-foreground">{category}</p>
    <div className="mt-3 flex items-center justify-between gap-2"><div className="text-xs">{stock}<br/>Minimum: {item.minimum_quantity} {unit}</div><Button variant="outline" disabled={disabled} onClick={()=>onOpen(item)}>View</Button></div></>;
});
const MobileCard=memo(function MobileCard(props:RowProps){
  return <article className="rounded-xl border border-border p-3" data-mobile-stock={props.row.item.id}><CardContents {...props}/></article>;
});
export function NativeInventoryRecordList({rows,compact,stockById,hasMetrics,disabled,onOpen}:{
  rows:InventoryListRow[];compact:boolean;stockById:ReadonlyMap<string,StockOverview>;
  hasMetrics:boolean;disabled:boolean;onOpen:(item:Item)=>void;
}){
  const empty=!rows.length&&<p className="p-5 text-center text-muted-foreground">No matching item records.</p>;
  function props(row:InventoryListRow):RowProps{
    return {row,stock:inventoryStockText(stockById.get(row.item.id),hasMetrics),disabled,onOpen};
  }
  return compact?<div className="inventory-mobile-layout space-y-3 md:hidden" aria-label="Mobile inventory records">
    {rows.map(row=><MobileCard key={row.item.id} {...props(row)}/>)}{empty}
  </div>:<div className="inventory-table-layout hidden overflow-x-auto md:block">
    <DataTable className="min-w-[780px]"><thead className="bg-muted text-xs uppercase text-muted-foreground"><tr>
      {["SKU / item","Company / location","Category","On hand","Minimum","Status","Details"].map(name=><th scope="col" className="p-3" key={name}>{name}</th>)}
    </tr></thead><tbody>{rows.map(row=><TableRow key={row.item.id} {...props(row)}/>)}</tbody></DataTable>{empty}
  </div>;
}
