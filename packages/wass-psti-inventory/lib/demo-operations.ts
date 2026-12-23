import { demoStock, locations, type Company, type Stock } from "./inventory.ts";

export type Location = { id: string; company: Company; name: string; storeroom: string; area: string; bin: string };
export type Movement = { id: string; stockId: string; company: Company; sku: string; item: string; location: string; unit: string; delta: number; before: number; after: number; reason: string; reference: string; at: string };
export type Transfer = { id: string; sourceId: string; destination: string; quantity: number; received: number; status: "Draft" | "Awaiting approval" | "Approved" | "In transit" | "Partially received" | "Received" | "Cancelled"; item: Stock };
export type Requisition = { id: string; stockId: string; department: string; purpose: string; quantity: number; issued: number; returned: number; status: "Requested" | "Approved" | "Partially issued" | "Issued" | "Returned" | "Cancelled" };
export type PurchaseReference = { id: string; stockId: string; supplier: string; ordered: number; received: number; currency: "PHP"; source: "Synthetic Material Sourcing reference" };
export type DemoState = { stock: Stock[]; locations: Location[]; movements: Movement[]; transfers: Transfer[]; requisitions: Requisition[]; purchases: PurchaseReference[]; next: number };
export type ItemInput = Omit<Stock,"id"|"quantity">;
export type Action =
  | {type:"item"; id?:string; item:ItemInput}
  | {type:"location"; location:Omit<Location,"id">}
  | {type:"movement"; stockId:string; delta:number; reason:string}
  | {type:"transfer"; stockId:string; destination:string; quantity:number; draft:boolean}
  | {type:"transfer-step"; id:string; step:"submit"|"approve"|"dispatch"|"receive"|"cancel"; quantity?:number}
  | {type:"requisition"; stockId:string; department:string; purpose:string; quantity:number}
  | {type:"requisition-step"; id:string; step:"approve"|"issue"|"return"|"cancel"; quantity?:number}
  | {type:"purchase-receive"; id:string; quantity:number};

export function initialDemo(): DemoState {
  return {stock:demoStock.map(x=>({...x})),locations:locations.map(x=>({...x,storeroom:"Main storage",area:"General",bin:"A-01"})),movements:[],transfers:[],requisitions:[],purchases:[{id:"DEMO-PO-001",stockId:"1",supplier:"Demo Office Supplier",ordered:100,received:0,currency:"PHP",source:"Synthetic Material Sourcing reference"}],next:1};
}
function requireText(value:string, label:string) {
  const text=value.trim(); if(!text) throw Error(label+" is required."); return text;
}
function whole(value:number,label="Quantity") { if(!Number.isSafeInteger(value)||value<=0) throw Error(label+" must be a positive whole number."); return value; }
function stockFor(state:DemoState,id:string) { const row=state.stock.find(x=>x.id===id); if(!row) throw Error("Select a valid stock record."); return row; }
function locationFor(state:DemoState,id:string) { const row=state.locations.find(x=>x.id===id); if(!row) throw Error("Select a valid location."); return row; }
function identifier(state:DemoState,prefix:string) { return "DEMO-"+prefix+"-"+String(state.next++).padStart(4,"0"); }
export function reserved(state:DemoState,id:string) {
  return state.transfers.filter(t=>t.sourceId===id&&["Awaiting approval","Approved"].includes(t.status)).reduce((n,t)=>n+t.quantity,0);
}
export function available(state:DemoState,id:string) { return stockFor(state,id).quantity-reserved(state,id); }
function movement(state:DemoState,id:string,delta:number,reason:string,reference:string,at:string) {
  if(!Number.isSafeInteger(delta)||delta===0) throw Error("Enter a nonzero whole quantity.");
  const row=stockFor(state,id); const after=row.quantity+delta;
  if(!Number.isSafeInteger(after)||after<0||after<reserved(state,id)) throw Error("Quantity exceeds available demo stock.");
  state.movements.unshift({id:identifier(state,"MOV"),stockId:id,company:row.company,sku:row.sku,item:row.name,location:row.location,unit:row.unit,delta,before:row.quantity,after,reason,reference,at});
  row.quantity=after;
}
function checkAvailable(state:DemoState,id:string,quantity:number) {
  whole(quantity); if(quantity>available(state,id)) throw Error("Quantity exceeds available demo stock.");
}
function transferTarget(state:DemoState,transfer:Transfer) {
  const target=locationFor(state,transfer.destination);
  const matched=state.stock.find(x=>x.company===target.company&&x.location===target.id&&x.sku.toLowerCase()===transfer.item.sku.toLowerCase());
  if(matched&&matched.unit!==transfer.item.unit) throw Error("Destination unit does not match source.");
  if(matched) return matched;
  const row={...transfer.item,id:identifier(state,"ITEM"),company:target.company,location:target.id,quantity:0};
  state.stock.push(row);return row;
}
export function applyDemo(previous:DemoState,action:Action,at=new Date().toISOString()): DemoState {
  const state=structuredClone(previous);
  switch(action.type) {
    case "location": {
      const input=action.location;
      if(!["WASS","PSTI"].includes(input.company)) throw Error("Select a company.");
      const location={...input,name:requireText(input.name,"Warehouse"),storeroom:requireText(input.storeroom,"Storeroom"),area:requireText(input.area,"Area"),bin:requireText(input.bin,"Bin")};
      if(state.locations.some(x=>x.company===location.company&&[x.name,x.storeroom,x.area,x.bin].join("/").toLowerCase()===[location.name,location.storeroom,location.area,location.bin].join("/").toLowerCase())) throw Error("Location already exists.");
      state.locations.push({...location,id:identifier(state,"LOC")});break;
    }
    case "item": {
      const input={...action.item,sku:requireText(action.item.sku,"SKU"),name:requireText(action.item.name,"Item name"),category:requireText(action.item.category,"Category"),unit:requireText(action.item.unit,"Unit")};
      if(locationFor(state,input.location).company!==input.company) throw Error("Location must belong to selected company.");
      if(!Number.isSafeInteger(input.min)||input.min<0||!Number.isFinite(input.unitCost)||input.unitCost<0) throw Error("Minimum and cost must be nonnegative.");
      if(state.stock.some(x=>x.id!==action.id&&x.company===input.company&&x.location===input.location&&x.sku.toLowerCase()===input.sku.toLowerCase())) throw Error("SKU already exists at this location.");
      if(action.id) {
        const row=stockFor(state,action.id);
        if(row.company!==input.company||row.location!==input.location||row.sku!==input.sku||row.unit!==input.unit) throw Error("Use stock movements or transfers to change stock identity.");
        Object.assign(row,input);
      } else state.stock.push({...input,id:identifier(state,"ITEM"),quantity:0});
      break;
    }
    case "movement": movement(state,action.stockId,action.delta,requireText(action.reason,"Reason"),identifier(state,"ADJ"),at);break;
    case "transfer": {
      const item=stockFor(state,action.stockId),dest=locationFor(state,action.destination);
      if(item.company===dest.company) throw Error("Choose a warehouse in the other company.");
      checkAvailable(state,item.id,action.quantity);
      state.transfers.unshift({id:identifier(state,"TR"),sourceId:item.id,destination:dest.id,quantity:action.quantity,received:0,status:action.draft?"Draft":"Awaiting approval",item:{...item}});
      break;
    }
    case "transfer-step": {
      const row=state.transfers.find(x=>x.id===action.id);if(!row) throw Error("Transfer not found.");
      if(action.step==="submit"&&row.status==="Draft"){checkAvailable(state,row.sourceId,row.quantity);row.status="Awaiting approval";}
      else if(action.step==="approve"&&row.status==="Awaiting approval"){row.status="Approved";}
      else if(action.step==="dispatch"&&row.status==="Approved"){row.status="In transit";movement(state,row.sourceId,-row.quantity,"Transfer dispatch",row.id,at);}
      else if(action.step==="receive"&&["In transit","Partially received"].includes(row.status)){
        const quantity=whole(action.quantity??0);
        if(quantity>row.quantity-row.received) throw Error("Receipt exceeds outstanding quantity.");
        const target=transferTarget(state,row);
        // Demo valuation uses the existing destination unit cost when present; no accounting posting.
        movement(state,target.id,quantity,"Transfer receipt",row.id,at);
        row.received+=quantity;row.status=row.received===row.quantity?"Received":"Partially received";
      } else if(action.step==="cancel"&&["Draft","Awaiting approval","Approved"].includes(row.status)){row.status="Cancelled";}
      else throw Error("Transfer action is not available in this state.");
      break;
    }
    case "requisition": {
      const row=stockFor(state,action.stockId);
      state.requisitions.unshift({id:identifier(state,"REQ"),stockId:row.id,department:requireText(action.department,"Department"),purpose:requireText(action.purpose,"Purpose"),quantity:whole(action.quantity),issued:0,returned:0,status:"Requested"});
      break;
    }
    case "requisition-step": {
      const row=state.requisitions.find(x=>x.id===action.id);if(!row)throw Error("Requisition not found.");
      if(action.step==="approve"&&row.status==="Requested")row.status="Approved";
      else if(action.step==="issue"&&["Approved","Partially issued"].includes(row.status)){
        const quantity=whole(action.quantity??0);if(quantity>row.quantity-row.issued)throw Error("Issue exceeds outstanding quantity.");
        movement(state,row.stockId,-quantity,"Department issue",row.id,at);row.issued+=quantity;row.status=row.issued===row.quantity?"Issued":"Partially issued";
      } else if(action.step==="return"&&["Partially issued","Issued"].includes(row.status)){
        const quantity=whole(action.quantity??0);if(quantity>row.issued-row.returned)throw Error("Return exceeds net issued quantity.");
        movement(state,row.stockId,quantity,"Department return",row.id,at);row.returned+=quantity;
        if(row.issued===row.quantity&&row.returned===row.issued)row.status="Returned";
      } else if(action.step==="cancel"&&["Requested","Approved"].includes(row.status))row.status="Cancelled";
      else throw Error("Requisition action is not available in this state.");
      break;
    }
    case "purchase-receive": {
      const row=state.purchases.find(x=>x.id===action.id);if(!row)throw Error("Purchase reference not found.");
      const quantity=whole(action.quantity);if(quantity>row.ordered-row.received)throw Error("Receipt exceeds purchase order balance.");
      movement(state,row.stockId,quantity,"Purchase receipt",row.id,at);row.received+=quantity;break;
    }
  }
  return state;
}
