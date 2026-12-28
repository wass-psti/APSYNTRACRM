import type {StockOverview} from "./native-inventory";

const fields=["company_code","on_hand","reserved","available","inbound_in_transit","outbound_in_transit"] as const;

/** Merge the signed visible-page quantities without replacing unchanged records. */
export function mergeVisibleStock(previous:StockOverview[],visible:StockOverview[]):StockOverview[]{
  const byId=new Map(visible.map(row=>[row.item_id,row]));
  let changed=false;
  const next=previous.map(row=>{
    const latest=byId.get(row.item_id);
    if(!latest)return row;
    byId.delete(row.item_id);
    if(fields.every(field=>row[field]===latest[field]))return row;
    changed=true;
    return latest;
  });
  if(byId.size){changed=true;next.push(...byId.values());}
  return changed?next:previous;
}
