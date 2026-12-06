// Native master-data contract. Uses the existing signed CRM API only.
import {reportDefinitions,type ReportQuery,type ReportPage,type ReportRow,type OperationalSummary} from './inventory-reports.ts';
export type Company = "WASS" | "PSTI";
export type CompanyFilter = Company | "ALL";
export type ReferenceKind = "category" | "unit" | "supplier" | "location";
export type Identifier = {kind:"barcode"|"qr";value:string};
export type CompanyRecord = {id:string;code:Company;name:string};
export type ReferenceRecord = {
  id:string;name:string;version:number;workspace_id:string;
  parent_id?:string|null;depth?:number;company_code?:Company;
  contact_email?:string|null;contact_phone?:string|null;
};
export type Item = {
  id:string;workspace_id:string;company_code:Company;sku:string;name:string;
  description:string;category_id:string;unit_id:string;supplier_id:string|null;
  default_location_id:string|null;minimum_quantity:number;unit_cost:number|null;
  selling_price:number|null;version:number;archived_at:string|null;
  identifiers:Identifier[];
};
export type ItemInput = {
  company_code:Company;sku:string;name:string;description:string;category_id:string;unit_id:string;
  supplier_id:string|null;default_location_id:string|null;minimum_quantity:number;
  unit_cost:number|null;selling_price:number|null;barcode:string|null;qr:string|null;
};
export type ReferenceInput = {name:string;parent_id?:string|null;depth?:number;company_code?:Company;contact_email?:string|null;contact_phone?:string|null};
export type Snapshot = {
  contract:"inventory-snapshot-v1";workspaceId:string;actorId:string;
  companies:CompanyRecord[];categories:ReferenceRecord[];units:ReferenceRecord[];
  suppliers:ReferenceRecord[];locations:ReferenceRecord[];items:Item[];
  nextCursor:string|null;activeItemCount:number;transactionMetricsAvailable:false;
};
export type SignedInventoryApi = {rpc(name:string,args:Record<string,unknown>,options?:{signal?:AbortSignal;retryUnauthorized?:boolean}):Promise<unknown>};
export type InventoryScope = {api:SignedInventoryApi;userId:string;workspaceId:string;signal:AbortSignal};
export type ItemLabel=Pick<Item,"id"|"company_code"|"sku"|"name">;
export type PurchaseStatus="draft"|"submitted"|"confirmed"|"partially_received"|"received"|"closed_partial"|"cancelled";
export type PurchaseContextKind="rfq"|"client"|"fund";
export type PurchaseContextInput={rfq_id?:string;rfq_revision?:string;client_po_id?:string;client_po_kind?:string;fund_request_id?:string};
export type PurchaseContextChoice={id:string;title:string;revision:string|null;record_kind:string|null};
export type PurchaseContextPage={sourceAvailable:boolean;records:PurchaseContextChoice[]};
export type PurchaseCloseInput={reason:string};
export type PurchaseLineInput={item_id:string;location_id:string;quantity:string;unit_price:string};
export type PurchaseLine=PurchaseLineInput&{id:string;unit_id:string;received:string;line_number:number;company_code:Company;workspace_id:string;order_id:string};
export type PurchaseInput={company_code:Company;supplier_id:string;supplier_po_id?:string;context?:PurchaseContextInput;order_number:string;currency:string;order_date:string;expected_date:string;lines:PurchaseLineInput[]};
export type PurchaseRecord=Omit<PurchaseInput,"lines"|"supplier_po_id"|"context">&{rfq_linked:boolean;client_linked:boolean;fund_linked:boolean;close_reason:string|null;id:string;workspace_id:string;supplier_name:string;source_linked:boolean;version:string;status:PurchaseStatus;lines:PurchaseLine[]};
export type PurchaseReceiptInput={delivery_reference:string;lines:{line_id:string;quantity:string}[]};
export type PurchaseSource={id:string;title:string;approved:boolean;linked:boolean};
export type PurchaseSources=DocumentPage<PurchaseSource>&{sourceAvailable:boolean};
export type PurchaseHistoryRecord={command_id:string;workspace_id:string;order_id:string;delivery_reference:string;actor_id:string;received_at:string;lines:{line_id:string;quantity:string}[]};
export type PurchaseMetrics={openOrders:number;awaitingConfirmation:number;receivingOrders:number;overdueOrders:number;incomingItems:number};
export type PurchaseAction="create"|"edit"|"submit"|"confirm"|"cancel"|"receive"|"close_remainder";
export type IdentifierLookupPage={records:Item[];truncated:boolean};
export type ReplenishmentPolicy={itemId:string;companyCode:Company;itemVersion:string;unitId:string;minimum:string;version:string;reorder:string|null;maximum:string|null;valid:boolean;archived:boolean};
function parseReplenishmentPolicy(r:JsonObject,company:Company,itemId:string):ReplenishmentPolicy{
  if(r.companyCode!==company||r.itemId!==itemId||!validId(r.unitId)||!ordinal(r.itemVersion)||!(r.version==="0"||ordinal(r.version))||
    typeof r.valid!=="boolean"||typeof r.archived!=="boolean"||quantity(requireDecimal(r.minimum))<0n||
    (r.reorder===null)!==(r.maximum===null)||(r.reorder!==null&&(quantity(requireDecimal(r.reorder))<0n||quantity(requireDecimal(r.maximum))<quantity(requireDecimal(r.reorder))))||
    (r.valid&&(r.reorder===null||quantity(requireDecimal(r.reorder))<quantity(requireDecimal(r.minimum)))))throw Error("Invalid replenishment policy.");
  return r as ReplenishmentPolicy;
}
export type StocktakeInput={company:Company;itemId:string;locationId:string;unitId:string;expectedVersion:string;counted:string;reason:string};
export type StocktakeReceipt={observed:string;counted:string;adjustment:string;observedVersion:string;version:string;movementId:string|null};
export function normalizeCount(value:string){
  const s=value.trim();if(/^0(?:\.0{1,3})?$/.test(s))return "0.000";
  const result=normalizeMovementQuantity(s);if(result.startsWith("-"))throw Error("Enter a non-negative physical count.");return result;
}
export type MovementKind="receive"|"issue"|"adjust";
export type MovementInput={company:Company;itemId:string;locationId:string;kind:MovementKind;delta:string;reason:string;reference?:string};
export type StockOverview={item_id:string;company_code:Company;on_hand:string;reserved:string;available:string;outbound_in_transit:string;inbound_in_transit:string};
export type StockBalance={workspace_id:string;company_code:Company;item_id:string;location_id:string;on_hand:string;reserved:string;available:string;version:string};
export type StockMovement={id:string;workspace_id:string;company_code:Company;item_id:string;location_id:string;kind:MovementKind;delta:string;before_quantity:string;after_quantity:string;reason:string;reference:string;created_at:string};
export type MovementReceipt={commandId:string;movementId:string;companyCode:Company;itemId:string;locationId:string;before:string;delta:string;after:string;reserved:string;version:string};
export type InventoryMetrics={activeItems:number;inStock:number;outOfStock:number;lowStock:number;reservedItems:number;openTransfers:number;openRequisitions:number;recent:StockMovement[]};
export type StockDetail={balances:StockBalance[];movements:StockMovement[];nextCursor:string|null};
export type TransferRecord={id:string;workspace_id:string;source_company:Company;source_item:string;source_location:string;destination_company:Company;destination_item:string;destination_location:string;quantity:string;received:string;status:"draft"|"requested"|"approved"|"in_transit"|"partially_received"|"received"|"cancelled";version:string};
export type RequisitionRecord={id:string;workspace_id:string;company_code:Company;item_id:string;location_id:string;department:string;purpose:string;quantity:string;issued:string;returned:string;status:"requested"|"approved"|"partially_issued"|"issued"|"returned"|"cancelled";version:string};
export type TransferInput=Pick<TransferRecord,"source_company"|"source_item"|"source_location"|"destination_company"|"destination_item"|"destination_location"|"quantity">;
export type RequisitionInput=Pick<RequisitionRecord,"company_code"|"item_id"|"location_id"|"department"|"purpose"|"quantity">;
export type TransferAction="create"|"submit"|"approve"|"dispatch"|"receive"|"cancel";
export type RequisitionAction="create"|"approve"|"issue"|"return"|"cancel";
export type DocumentKind="transfer"|"requisition";
export type BatchRecord={id:string;workspace_id:string;kind:DocumentKind;source_company:Company;destination_company:Company|null;department:string|null;purpose:string|null;status:TransferRecord["status"]|RequisitionRecord["status"];version:string;lines:(TransferRecord|RequisitionRecord)[]};
export type BatchInput={lines:TransferInput[]|RequisitionInput[]}|{line_id:string;quantity:string}|Record<string,never>;
export type DocumentPage<T>={records:T[];nextCursor:string|null};
type JsonObject=Record<string,unknown>;
function object(value:unknown):JsonObject {
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Invalid Inventory response.");
  return value as JsonObject;
}
function records(value:unknown):JsonObject[] {
  if(!Array.isArray(value))throw Error("Invalid Inventory record list.");
  return value.map(object);
}
function isCompany(value:unknown):value is Company {return value==="WASS"||value==="PSTI";}
function validVersion(value:unknown) {return typeof value==="number"&&Number.isSafeInteger(value)&&value>0;}
function validId(value:unknown):value is string {return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);}
function validateReference(value:JsonObject,workspaceId:string) {
  if(!validId(value.id)||value.workspace_id!==workspaceId||typeof value.name!=="string"||!validVersion(value.version))
    throw Error("Inventory reference response is invalid.");
  return value as ReferenceRecord;
}
function validateItem(value:JsonObject,workspaceId:string) {
  if(!validId(value.id)||value.workspace_id!==workspaceId||!isCompany(value.company_code)||
    typeof value.sku!=="string"||typeof value.name!=="string"||!validVersion(value.version)||
    !validId(value.category_id)||!validId(value.unit_id)||!Array.isArray(value.identifiers)||
    value.identifiers.some((entry:unknown)=>{const row=object(entry);return !["barcode","qr"].includes(String(row.kind))||typeof row.value!=="string";}))
    throw Error("Inventory item response is invalid.");
  return value as Item;
}
function decimal(value:unknown):value is string {return typeof value==="string"&&/^-?\d{1,15}\.\d{3}$/.test(value);}
export function normalizeMovementQuantity(value:string):string {
  const text=value.trim();
  if(!/^-?\d{1,15}(?:\.\d{1,3})?$/.test(text))throw Error("Enter a quantity with at most three decimal places.");
  const [whole,fraction=""]=text.split(".");
  const normalized=whole+"."+fraction.padEnd(3,"0");
  if(quantity(normalized)===0n)throw Error("Enter a nonzero quantity.");
  return normalized;
}
function ordinal(value:unknown):value is string {return typeof value==="string"&&/^[1-9]\d{0,18}$/.test(value)&&BigInt(value)<=9223372036854775807n;}
function quantity(value:string):bigint {return BigInt(value.replace(".",""));}
function requireDecimal(value:unknown):string {if(!decimal(value))throw Error("Invalid exact stock quantity.");return value;}
function validStockKind(value:unknown):value is MovementKind {return value==="receive"||value==="issue"||value==="adjust";}
function validateDocument(row:JsonObject,kind:"transfer",workspaceId:string):TransferRecord;
function validateDocument(row:JsonObject,kind:"requisition",workspaceId:string):RequisitionRecord;
function validateDocument(row:JsonObject,kind:DocumentKind,workspaceId:string):TransferRecord|RequisitionRecord;
function validateDocument(row:JsonObject,kind:DocumentKind,workspaceId:string):TransferRecord|RequisitionRecord {
  if(!validId(row.id)||row.workspace_id!==workspaceId||!ordinal(row.version)||quantity(requireDecimal(row.quantity))<=0n)
    throw Error("Invalid Inventory document response.");
  const total=quantity(requireDecimal(row.quantity));
  if(kind==="transfer"){
    const received=quantity(requireDecimal(row.received));
    if(!isCompany(row.source_company)||!isCompany(row.destination_company)||!validId(row.source_item)||!validId(row.destination_item)||
      !validId(row.source_location)||!validId(row.destination_location)||row.source_location===row.destination_location||
      !["draft","requested","approved","in_transit","partially_received","received","cancelled"].includes(String(row.status))||
      received<0n||received>total||(row.status==="received"&&received!==total)||
      (row.status==="partially_received"&&(received<=0n||received>=total))||
      (!["received","partially_received"].includes(String(row.status))&&received!==0n))
      throw Error("Invalid Inventory transfer response.");
    return row as TransferRecord;
  }
  const issued=quantity(requireDecimal(row.issued)),returned=quantity(requireDecimal(row.returned));
  if(!isCompany(row.company_code)||!validId(row.item_id)||!validId(row.location_id)||typeof row.department!=="string"||
    typeof row.purpose!=="string"||!["requested","approved","partially_issued","issued","returned","cancelled"].includes(String(row.status))||
    issued<0n||issued>total||returned<0n||returned>issued||
    (["requested","approved","cancelled"].includes(String(row.status))&&issued!==0n)||
    (row.status==="partially_issued"&&(issued<=0n||issued>=total))||
    (row.status==="issued"&&(issued!==total||returned>=issued))||
    (row.status==="returned"&&(issued!==total||returned!==issued)))
    throw Error("Invalid Inventory requisition response.");
  return row as RequisitionRecord;
}
function validateBatch(row:JsonObject,kind:DocumentKind,workspaceId:string):BatchRecord {
  if(!validId(row.id)||row.workspace_id!==workspaceId||row.kind!==kind||!ordinal(row.version)||!isCompany(row.source_company))
    throw Error("Invalid Inventory document header.");
  const lines=records(row.lines).map(x=>validateDocument(x,kind,workspaceId));
  if(lines.length<2||lines.length>50||new Set(lines.map(l=>l.id)).size!==lines.length)
    throw Error("Invalid Inventory document lines.");
  let expected:string;
  if(kind==="transfer"){
    const transfers=lines as TransferRecord[];
    if(!isCompany(row.destination_company)||row.department!==null||row.purpose!==null||
      transfers.some(l=>l.source_company!==row.source_company||l.destination_company!==row.destination_company))
      throw Error("Invalid transfer header scope.");
    const all=(status:TransferRecord["status"])=>transfers.every(l=>l.status===status);
    expected=all("received")?"received":transfers.some(l=>quantity(l.received)>0n)?"partially_received":all("in_transit")?"in_transit":all("approved")?"approved":all("requested")?"requested":all("cancelled")?"cancelled":all("draft")?"draft":"invalid";
  }else{
    const requests=lines as RequisitionRecord[];
    if(row.destination_company!==null||typeof row.department!=="string"||typeof row.purpose!=="string"||
      requests.some(l=>l.company_code!==row.source_company||l.department!==row.department||l.purpose!==row.purpose))
      throw Error("Invalid requisition header scope.");
    expected=requests.every(l=>l.status==="returned")?"returned":requests.every(l=>l.issued===l.quantity)?"issued":
      requests.some(l=>quantity(l.issued)>0n)?"partially_issued":requests.every(l=>l.status==="approved")?"approved":
      requests.every(l=>l.status==="cancelled")?"cancelled":requests.every(l=>l.status==="requested")?"requested":"invalid";
  }
  if(expected==="invalid"||row.status!==expected)throw Error("Invalid document header status.");
  return {...row,lines} as BatchRecord;
}
function validatePurchase(row:JsonObject,workspaceId:string):PurchaseRecord {
  if(!validId(row.id)||row.workspace_id!==workspaceId||!isCompany(row.company_code)||!validId(row.supplier_id)||
    typeof row.supplier_name!=="string"||typeof row.order_number!=="string"||typeof row.source_linked!=="boolean"||
    !["PHP","USD","EUR","JPY","SGD","GBP","AUD","CNY"].includes(String(row.currency))||!ordinal(row.version)||
    ![row.rfq_linked,row.client_linked,row.fund_linked].every(x=>typeof x==="boolean")||
    !["draft","submitted","confirmed","partially_received","received","closed_partial","cancelled"].includes(String(row.status))||
    (row.status==="closed_partial"?typeof row.close_reason!=="string"||!row.close_reason.trim():row.close_reason!==null)||
    typeof row.order_date!=="string"||typeof row.expected_date!=="string"||row.expected_date<row.order_date)
    throw Error("Invalid purchase response.");
  const lines=records(row.lines).map((l,i)=>{
    const ordered=quantity(requireDecimal(l.quantity)),received=quantity(requireDecimal(l.received));
    if(!validId(l.id)||l.order_id!==row.id||l.workspace_id!==workspaceId||l.company_code!==row.company_code||l.line_number!==i+1||
      !validId(l.item_id)||!validId(l.location_id)||!validId(l.unit_id)||ordered<=0n||received<0n||received>ordered||
      typeof l.unit_price!=="string"||!/^\d{1,14}\.\d{4}$/.test(l.unit_price))
      throw Error("Invalid purchase line.");
    return l as PurchaseLine;
  });
  if(!lines.length||lines.length>50||new Set(lines.map(l=>l.id)).size!==lines.length)throw Error("Invalid purchase lines.");
  const allReceived=lines.every(l=>l.received===l.quantity),anyReceived=lines.some(l=>quantity(l.received)>0n);
  if((row.status==="received"&&!allReceived)||(["partially_received","closed_partial"].includes(String(row.status))&&(!anyReceived||allReceived))||
    (!["received","partially_received","closed_partial"].includes(String(row.status))&&anyReceived))throw Error("Invalid purchase receiving status.");
  return {...row,lines} as PurchaseRecord;
}
export function createNativeInventoryRepository(scope:InventoryScope) {
  const {api,userId,workspaceId,signal}=scope;
  async function rpc(name:string,args:Record<string,unknown>,contract:string,write=false) {
    signal.throwIfAborted();
    const response=object(await api.rpc(name,{p_workspace_id:workspaceId,...args},{signal,...(write?{retryUnauthorized:false}:{})}));
    signal.throwIfAborted();
    if(response.contract!==contract||response.actorId!==userId||response.workspaceId!==workspaceId)
      throw Error("Inventory response does not match the signed workspace.");
    return response;
  }
  return {
    async lookupIdentifier(company:CompanyFilter,value:string):Promise<IdentifierLookupPage>{
      const identifier=value.trim();
      if(!identifier||identifier.length>512)throw Error('Enter a barcode, QR identifier or SKU.');
      const row=await rpc('inventory_identifier_lookup_v1',{p_company_code:company==='ALL'?null:company,p_value:identifier},'inventory-identifier-lookup-v1');
      if(row.companyCode!==(company==='ALL'?null:company)||typeof row.truncated!=='boolean')throw Error('Identifier lookup scope is invalid.');
      const foundItems=records(row.records).map(x=>validateItem(x,workspaceId));
      if(foundItems.length>10||new Set(foundItems.map(x=>x.id)).size!==foundItems.length||foundItems.some(x=>
        (company!=='ALL'&&x.company_code!==company)||x.archived_at!==null||
        (x.sku.toLowerCase()!==identifier.toLowerCase()&&!x.identifiers.some(id=>id.value.trim().toLowerCase()===identifier.toLowerCase()))))
        throw Error('Identifier lookup results do not match the requested code.');
      if(row.truncated&&foundItems.length!==10)throw Error('Identifier lookup pagination is inconsistent.');
      return {records:foundItems,truncated:row.truncated};
    },
    async replenishmentPolicy(company:Company,itemId:string):Promise<ReplenishmentPolicy>{
      return parseReplenishmentPolicy(await rpc("inventory_replenishment_policy_v1",{p_company_code:company,p_item_id:itemId},"inventory-replenishment-policy-v1"),company,itemId);
    },
    async saveReplenishmentPolicy(commandId:string,policy:ReplenishmentPolicy,reorder:string|null,maximum:string|null):Promise<ReplenishmentPolicy>{
      const r=await rpc("inventory_set_replenishment_policy_v1",{p_command_id:commandId,p_company_code:policy.companyCode,p_item_id:policy.itemId,
        p_expected_item_version:policy.itemVersion,p_expected_policy_version:policy.version,p_reorder:reorder===null?null:normalizeCount(reorder),
        p_maximum:maximum===null?null:normalizeCount(maximum)},"inventory-replenishment-policy-v1",true);
      const saved=parseReplenishmentPolicy(r,policy.companyCode,policy.itemId);
      if(r.commandId!==commandId||saved.itemVersion!==policy.itemVersion||BigInt(saved.version)!==BigInt(policy.version)+1n||saved.archived||
        saved.reorder!==(reorder===null?null:normalizeCount(reorder))||saved.maximum!==(maximum===null?null:normalizeCount(maximum)))
        throw Error("Replenishment policy receipt could not be reconciled.");
      return saved;
    },
    async stocktake(commandId:string,input:StocktakeInput):Promise<StocktakeReceipt>{
      const count=normalizeCount(input.counted);
      const r=await rpc("inventory_stocktake_command_v1",{p_command_id:commandId,p_company_code:input.company,p_item_id:input.itemId,
        p_location_id:input.locationId,p_unit_id:input.unitId,p_expected_version:input.expectedVersion,p_counted:count,p_reason:input.reason},"inventory-stocktake-v1",true);
      const observed=quantity(requireDecimal(r.observed)),counted=quantity(requireDecimal(r.counted)),adjustment=quantity(requireDecimal(r.adjustment));
      if(r.commandId!==commandId||r.companyCode!==input.company||r.itemId!==input.itemId||r.locationId!==input.locationId||r.unitId!==input.unitId||
        r.observedVersion!==input.expectedVersion||counted!==quantity(count)||observed<0n||counted<0n||counted-observed!==adjustment||
        !(r.version==="0"||ordinal(r.version))||BigInt(String(r.version))!==BigInt(input.expectedVersion)+(adjustment===0n?0n:1n)||
        (adjustment===0n?r.movementId!==null:!ordinal(r.movementId)))throw Error("Stocktake receipt could not be reconciled. Retain the original command ID.");
      return {observed:String(r.observed),counted:String(r.counted),adjustment:String(r.adjustment),observedVersion:String(r.observedVersion),version:String(r.version),movementId:r.movementId as string|null};
    },
    async operationalSummary(company:CompanyFilter):Promise<OperationalSummary> {
      const row=await rpc("inventory_operational_summary_v1",{p_company_code:company==="ALL"?null:company},"inventory-operational-summary-v1");
      const count=(n:unknown):number=>{if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0)throw Error("Invalid operational count.");return n;};
      if(row.companyCode!==(company==="ALL"?null:company)||typeof row.asOf!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(row.asOf))throw Error("Invalid dashboard scope.");
      const months=records(row.months).map(x=>{
        if(typeof x.month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(x.month))throw Error("Invalid month.");
        return {month:x.month,received:count(x.received),issued:count(x.issued),adjusted:count(x.adjusted)};
      });
      const categories=records(row.categories).map(x=>{
        if(typeof x.id!=="string"||(!validId(x.id)&&x.id!=="other")||typeof x.label!=="string")throw Error("Invalid category count.");
        return {id:x.id,label:x.label,count:count(x.count)};
      });
      const f=object(row.frequency),frequency={none:count(f.none),occasional:count(f.occasional),frequent:count(f.frequent)},activeCount=count(row.activeCount);
      if(months.length!==6||months.some((x,i)=>i>0&&x.month<=months[i-1].month)||months.at(-1)?.month!==row.asOf.slice(0,7)||
        categories.length>9||new Set(categories.map(x=>x.id)).size!==categories.length||categories.reduce((n,x)=>n+x.count,0)!==activeCount||
        frequency.none+frequency.occasional+frequency.frequent!==activeCount)throw Error("Inconsistent operational summary.");
      return {asOf:row.asOf,months,categories,frequency,activeCount};
    },
    async report(query:ReportQuery,after:string|null=null):Promise<ReportPage> {
      const {kind,company,from,through}=query;
      const d=reportDefinitions[kind];
      const date=(x:string|null)=>x===null||(/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x);
      if(!d||!date(from)||!date(through)||(d.dates==="range"&&(!from||!through||from>through))||
        (d.dates==="through"&&(!through||from!==null))||(d.dates==="none"&&(from!==null||through!==null)))throw Error("Invalid report filters.");
      const row=await rpc("inventory_report_v1",{p_kind:kind,p_company_code:company==="ALL"?null:company,p_from:from,p_through:through,p_after:after,p_limit:50},"inventory-report-v1");
      if(row.kind!==kind||row.companyCode!==(company==="ALL"?null:company)||row.from!==from||row.through!==through||
        (row.nextCursor!==null&&(typeof row.nextCursor!=="string"||row.nextCursor.length>160)))throw Error("Invalid report scope.");
      const result=records(row.records).map(x=>{
        if(typeof x.key!=="string"||!x.key||x.key.length>160||!isCompany(x.company)||
          (x.counterparty!==null&&(kind!=="transfers"||!isCompany(x.counterparty)))||
          (company!=="ALL"&&x.company!==company&&x.counterparty!==company)||
          !Array.isArray(x.cells)||x.cells.length!==d.columns.length||
          x.cells.some((v:unknown,i:number)=>typeof v!=="string"||((d.numeric as readonly number[]).includes(i)&&!(kind==="receipts"&&i===10&&v==="Not captured")&&! /^-?\d+(?:\.\d+)?$/.test(v))||
            (kind==="replenishment"&&[9,10,11].includes(i)&&!["Not set","Not calculated"].includes(String(v))&&! /^\d+(?:\.\d+)?$/.test(v))||
            (kind==="receipts"&&i===10&&v!=="Not captured"&&! /^\d+(?:\.\d+)?$/.test(v))))throw Error("Invalid report row.");
        return x as ReportRow;
      });
      if(result.length>50||result.some((x,i)=>i>0?x.key<=result[i-1].key:after!==null&&x.key<=after)||
        (row.nextCursor!==null&&(!result.length||row.nextCursor!==result.at(-1)?.key)))throw Error("Invalid report pagination.");
      return {records:result,nextCursor:row.nextCursor as string|null};
    },
    async itemLabels(ids:string[]):Promise<ItemLabel[]> {
      if(ids.length>100||new Set(ids).size!==ids.length||ids.some(x=>!validId(x)))throw Error("Invalid item label request.");
      if(!ids.length)return [];
      const row=await rpc("inventory_item_labels_v1",{p_item_ids:ids},"inventory-item-labels-v1");
      const result=records(row.records).map(x=>{
        if(!validId(x.id)||!ids.includes(String(x.id))||!isCompany(x.company_code)||typeof x.sku!=="string"||typeof x.name!=="string")
          throw Error("Invalid item label.");
        return x as ItemLabel;
      });
      if(new Set(result.map(x=>x.id)).size!==result.length)throw Error("Duplicate item label.");
      return result;
    },
    async purchaseContext(kind:PurchaseContextKind,company:Company,sourceId:string|null=null,query="",orderId:string|null=null):Promise<PurchaseContextPage> {
      const row=await rpc("inventory_purchase_context_v1",{p_kind:kind,p_company_code:company,p_supplier_po_id:sourceId,p_query:query,p_order_id:orderId},"inventory-purchase-context-v1");
      if(row.kind!==kind||row.companyCode!==company||row.orderId!==orderId||typeof row.sourceAvailable!=="boolean")throw Error("Invalid purchase reference scope.");
      const result=records(row.records).map(x=>{
        if(!validId(x.id)||typeof x.title!=="string"||(kind==="rfq"?!ordinal(x.revision):x.revision!==null)||
          (kind==="client"?!["native","legacy"].includes(String(x.record_kind)):x.record_kind!==null))throw Error("Invalid purchase reference.");
        return x as PurchaseContextChoice;
      });
      if(result.length>50||(!row.sourceAvailable&&result.length)||new Set(result.map(x=>x.id+":"+x.record_kind)).size!==result.length)throw Error("Invalid reference results.");
      return {sourceAvailable:row.sourceAvailable,records:result};
    },
    async purchaseSources(supplierId:string,afterId:string|null=null):Promise<PurchaseSources> {
      const row=await rpc("inventory_purchase_sources_v1",{p_supplier_id:supplierId,p_after_id:afterId,p_limit:50},"inventory-purchase-sources-v1");
      if(row.supplierId!==supplierId||typeof row.sourceAvailable!=="boolean"||(row.nextCursor!==null&&!validId(row.nextCursor)))throw Error("Invalid supplier source page.");
      const result=records(row.records).map(x=>{
        if(!validId(x.id)||typeof x.title!=="string"||typeof x.approved!=="boolean"||typeof x.linked!=="boolean")throw Error("Invalid supplier source.");
        return x as PurchaseSource;
      });
      if(result.length>50||(!row.sourceAvailable&&result.length)||result.some((x,i)=>i>0?x.id<=result[i-1].id:afterId!==null&&x.id<=afterId)||
        (row.nextCursor!==null&&(!result.length||row.nextCursor!==result.at(-1)?.id)))throw Error("Invalid supplier source pagination.");
      return {records:result,nextCursor:row.nextCursor as string|null,sourceAvailable:row.sourceAvailable};
    },
    async purchaseHistory(orderId:string,beforeId:string|null=null):Promise<DocumentPage<PurchaseHistoryRecord>> {
      const row=await rpc("inventory_purchase_history_v1",{p_id:orderId,p_before_id:beforeId,p_limit:50},"inventory-purchase-history-v1");
      if(row.orderId!==orderId||(row.nextCursor!==null&&!validId(row.nextCursor)))throw Error("Invalid purchase receipt history.");
      const result=records(row.records).map(x=>{
        if(!validId(x.command_id)||x.workspace_id!==workspaceId||x.order_id!==orderId||!validId(x.actor_id)||typeof x.delivery_reference!=="string"||typeof x.received_at!=="string")throw Error("Invalid delivery receipt.");
        const lines=records(x.lines).map(l=>{if(!validId(l.line_id)||quantity(requireDecimal(l.quantity))<=0n)throw Error("Invalid delivery line.");return l as {line_id:string;quantity:string};});
        if(!lines.length||lines.length>50||new Set(lines.map(l=>l.line_id)).size!==lines.length)throw Error("Invalid delivery receipt lines.");
        return {...x,lines} as PurchaseHistoryRecord;
      });
      if(result.length>50||result.some((x,i)=>i>0?x.command_id>=result[i-1].command_id:beforeId!==null&&x.command_id>=beforeId)||
        (row.nextCursor!==null&&(!result.length||row.nextCursor!==result.at(-1)?.command_id)))throw Error("Invalid receipt history pagination.");
      return {records:result,nextCursor:row.nextCursor as string|null};
    },
    async purchaseMetrics(company:CompanyFilter="ALL"):Promise<PurchaseMetrics> {
      const row=await rpc("inventory_purchase_metrics_v1",{p_company_code:company==="ALL"?null:company},"inventory-purchase-metrics-v1");
      if(row.companyCode!==(company==="ALL"?null:company))throw Error("Invalid purchase metric scope.");
      const summary=object(row.summary),count=(v:unknown):number=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw Error("Invalid purchase metric.");return v;};
      const openOrders=count(summary.openOrders),awaitingConfirmation=count(summary.awaitingConfirmation),receivingOrders=count(summary.receivingOrders),overdueOrders=count(summary.overdueOrders);
      if(openOrders!==awaitingConfirmation+receivingOrders||overdueOrders>receivingOrders)throw Error("Inconsistent purchase metrics.");
      return {openOrders,awaitingConfirmation,receivingOrders,overdueOrders,incomingItems:count(row.incomingItems)};
    },
    async purchases(company:CompanyFilter="ALL",afterId:string|null=null):Promise<DocumentPage<PurchaseRecord>> {
      const row=await rpc("inventory_purchases_v1",{p_company_code:company==="ALL"?null:company,p_after_id:afterId,p_limit:50},"inventory-purchases-v1");
      const result=records(row.records).map(x=>validatePurchase(x,workspaceId));
      if((row.nextCursor!==null&&!validId(row.nextCursor))||result.length>50||
        result.some((x,i)=>(company!=="ALL"&&x.company_code!==company)||(i>0?x.id<=result[i-1].id:afterId!==null&&x.id<=afterId))||
        (row.nextCursor!==null&&(!result.length||row.nextCursor!==result.at(-1)?.id)))
        throw Error("Invalid purchase page scope.");
      return {records:result,nextCursor:row.nextCursor as string|null};
    },
    async purchaseCommand(commandId:string,id:string,action:PurchaseAction,expectedVersion:string|null,record:PurchaseInput|PurchaseReceiptInput|PurchaseCloseInput|Record<string,never>={}):Promise<PurchaseRecord> {
      const row=await rpc("inventory_purchase_command_v1",{p_command_id:commandId,p_id:id,p_action:action,p_expected_version:expectedVersion,p_record:record},"inventory-purchase-v1",true);
      const saved=validatePurchase(object(row.record),workspaceId);
      if(row.commandId!==commandId||saved.id!==id||BigInt(saved.version)!==(expectedVersion===null?1n:BigInt(expectedVersion)+1n))
        throw Error("Purchase receipt could not be reconciled. Retain the original command ID.");
      return saved;
    },
    async metrics(company:CompanyFilter="ALL"):Promise<InventoryMetrics> {
      const row=await rpc("inventory_metrics_v1",{p_company_code:company==="ALL"?null:company},"inventory-metrics-v1");
      const summary=object(row.summary);
      const count=(v:unknown):number=>{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw Error("Invalid Inventory metric.");return v;};
      if(row.companyCode!==(company==="ALL"?null:company))throw Error("Invalid Inventory metrics scope.");
      const activeItems=count(summary.activeItems),inStock=count(summary.inStock),outOfStock=count(summary.outOfStock),lowStock=count(summary.lowStock),reservedItems=count(summary.reservedItems);
      if(inStock+outOfStock!==activeItems||lowStock>inStock||reservedItems>inStock)throw Error("Inconsistent Inventory metrics.");
      const recent=records(row.recent).map(x=>{
        const before=quantity(requireDecimal(x.before_quantity)),delta=quantity(requireDecimal(x.delta)),after=quantity(requireDecimal(x.after_quantity));
        if(x.workspace_id!==workspaceId||!isCompany(x.company_code)||(company!=="ALL"&&x.company_code!==company)||
          !validId(x.item_id)||!validId(x.location_id)||!ordinal(x.id)||!validStockKind(x.kind)||
          before<0n||after<0n||delta===0n||before+delta!==after||(x.kind==="receive"&&delta<0n)||(x.kind==="issue"&&delta>0n)||
          typeof x.reason!=="string"||typeof x.reference!=="string"||typeof x.created_at!=="string")throw Error("Invalid recent movement.");
        return x as StockMovement;
      });
      if(recent.length>10||recent.some((x,i)=>i>0&&BigInt(x.id)>=BigInt(recent[i-1].id)))throw Error("Invalid recent movement order.");
      return {activeItems,inStock,outOfStock,lowStock,reservedItems,openTransfers:count(row.openTransfers),openRequisitions:count(row.openRequisitions),recent};
    },
    async stockOverview(items:Pick<Item,"id"|"company_code">[],company:CompanyFilter="ALL"):Promise<StockOverview[]> {
      if(items.length>100||new Set(items.map(i=>i.id)).size!==items.length)throw Error("Invalid stock overview request.");
      if(!items.length)return [];
      const row=await rpc("inventory_stock_overview_v1",{p_item_ids:items.map(i=>i.id),p_company_code:company==="ALL"?null:company},"inventory-stock-overview-v1");
      if(row.companyCode!==(company==="ALL"?null:company))throw Error("Invalid stock overview scope.");
      const aggregate=(v:unknown)=>{if(typeof v!=="string"||!/^\d{1,30}\.\d{3}$/.test(v))throw Error("Invalid stock overview quantity.");return BigInt(v.replace(".",""));};
      const result=records(row.records).map(x=>{
        const item=items.find(i=>i.id===x.item_id);
        if(!item||x.company_code!==item.company_code||(company!=="ALL"&&x.company_code!==company)||
          aggregate(x.on_hand)-aggregate(x.reserved)!==aggregate(x.available))throw Error("Invalid stock overview record.");
        aggregate(x.outbound_in_transit);aggregate(x.inbound_in_transit);
        return x as StockOverview;
      });
      if(result.length!==items.length||new Set(result.map(x=>x.item_id)).size!==result.length)throw Error("Incomplete stock overview.");
      return result;
    },
    async stockDetail(company:Company,itemId:string,beforeId:string|null=null):Promise<StockDetail> {
      const row=await rpc("inventory_stock_detail_v1",{p_company_code:company,p_item_id:itemId,p_before_id:beforeId,p_limit:50},"inventory-stock-detail-v1");
      if(row.companyCode!==company||row.itemId!==itemId||(row.nextCursor!==null&&!ordinal(row.nextCursor)))
        throw Error("Inventory stock scope is invalid.");
      const inScope=(x:JsonObject)=>x.workspace_id===workspaceId&&x.company_code===company&&x.item_id===itemId&&validId(x.location_id);
      const balances=records(row.balances).map(x=>{
        const on=quantity(requireDecimal(x.on_hand)),reserved=quantity(requireDecimal(x.reserved)),available=quantity(requireDecimal(x.available));
        if(!inScope(x)||!ordinal(x.version)||on<0n||reserved<0n||available<0n||on-reserved!==available)
          throw Error("Invalid stock balance.");
        return x as StockBalance;
      });
      const movements=records(row.movements).map(x=>{
        const before=quantity(requireDecimal(x.before_quantity)),delta=quantity(requireDecimal(x.delta)),after=quantity(requireDecimal(x.after_quantity));
        if(!inScope(x)||!ordinal(x.id)||!validStockKind(x.kind)||before<0n||after<0n||delta===0n||before+delta!==after||
          (x.kind==="receive"&&delta<0n)||(x.kind==="issue"&&delta>0n)||typeof x.reason!=="string"||
          typeof x.reference!=="string"||typeof x.created_at!=="string")
          throw Error("Invalid stock movement.");
        return x as StockMovement;
      });
      if(new Set(balances.map(x=>x.location_id)).size!==balances.length||movements.length>50||
        movements.some((x,i)=>i>0?BigInt(x.id)>=BigInt(movements[i-1].id):beforeId!==null&&BigInt(x.id)>=BigInt(beforeId))||
        (row.nextCursor!==null&&(movements.length===0||row.nextCursor!==movements.at(-1)?.id)))
        throw Error("Invalid stock detail pagination.");
      return {balances,movements,nextCursor:row.nextCursor as string|null};
    },
    async postMovement(commandId:string,input:MovementInput):Promise<MovementReceipt> {
      const row=await rpc("inventory_post_movement_v1",{p_command_id:commandId,p_company_code:input.company,p_item_id:input.itemId,
        p_location_id:input.locationId,p_kind:input.kind,p_delta:input.delta,p_reason:input.reason,p_reference:input.reference??""},"inventory-movement-v1",true);
      const before=quantity(requireDecimal(row.before)),delta=quantity(requireDecimal(row.delta)),after=quantity(requireDecimal(row.after)),reserved=quantity(requireDecimal(row.reserved));
      if(row.commandId!==commandId||row.companyCode!==input.company||row.itemId!==input.itemId||row.locationId!==input.locationId||
        !ordinal(row.movementId)||!ordinal(row.version)||before<0n||reserved<0n||after<reserved||before+delta!==after||
        delta!==quantity(normalizeMovementQuantity(input.delta)))
        throw Error("Inventory movement receipt could not be reconciled. Retain the original command ID.");
      return row as MovementReceipt;
    },
    async batches(kind:DocumentKind,company:CompanyFilter="ALL",afterId:string|null=null):Promise<DocumentPage<BatchRecord>> {
      const row=await rpc("inventory_batches_v1",{p_kind:kind,p_company_code:company==="ALL"?null:company,p_after_id:afterId,p_limit:50},"inventory-batches-v1");
      if(row.kind!==kind||(row.nextCursor!==null&&!validId(row.nextCursor)))throw Error("Invalid document header page.");
      const result=records(row.records).map(x=>validateBatch(x,kind,workspaceId));
      if(result.length>50||result.some((x,i)=>(company!=="ALL"&&x.source_company!==company&&x.destination_company!==company)||
        (i>0?x.id<=result[i-1].id:afterId!==null&&x.id<=afterId))||
        (row.nextCursor!==null&&(result.length===0||row.nextCursor!==result.at(-1)?.id)))
        throw Error("Invalid document header scope or pagination.");
      return {records:result,nextCursor:row.nextCursor as string|null};
    },
    async batchCommand(commandId:string,id:string,kind:DocumentKind,action:TransferAction|RequisitionAction,expectedVersion:string|null,record:BatchInput={}):Promise<BatchRecord> {
      const row=await rpc("inventory_batch_command_v1",{p_command_id:commandId,p_id:id,p_kind:kind,p_action:action,p_expected_version:expectedVersion,p_record:record},"inventory-batch-v1",true);
      const saved=validateBatch(object(row.record),kind,workspaceId);
      if(row.commandId!==commandId||saved.id!==id||BigInt(saved.version)!==(expectedVersion===null?1n:BigInt(expectedVersion)+1n))
        throw Error("Inventory document receipt could not be reconciled. Retain the original command ID.");
      return saved;
    },
    async documents(kind:DocumentKind,company:CompanyFilter="ALL",afterId:string|null=null):Promise<DocumentPage<TransferRecord|RequisitionRecord>> {
      const row=await rpc("inventory_documents_v1",{p_kind:kind,p_company_code:company==="ALL"?null:company,p_after_id:afterId,p_limit:50},"inventory-documents-v1");
      if(row.kind!==kind||(row.nextCursor!==null&&!validId(row.nextCursor)))throw Error("Invalid Inventory document page.");
      const result=records(row.records).map(x=>validateDocument(x,kind,workspaceId));
      if(result.length>50||result.some((x,i)=>("source_company" in x?company!=="ALL"&&x.source_company!==company&&x.destination_company!==company:company!=="ALL"&&x.company_code!==company)||
        (i>0?x.id<=result[i-1].id:afterId!==null&&x.id<=afterId))||
        (row.nextCursor!==null&&(result.length===0||row.nextCursor!==result.at(-1)?.id)))
        throw Error("Invalid Inventory document scope or pagination.");
      return {records:result,nextCursor:row.nextCursor as string|null};
    },
    async transferCommand(commandId:string,id:string,action:TransferAction,expectedVersion:string|null,record:TransferInput|{quantity:string}|Record<string,never>={}):Promise<TransferRecord> {
      const row=await rpc("inventory_transfer_command_v1",{p_command_id:commandId,p_id:id,p_action:action,p_expected_version:expectedVersion,p_record:record},"inventory-transfer-v1",true);
      const saved=validateDocument(object(row.record),"transfer",workspaceId);
      if(row.commandId!==commandId||saved.id!==id||BigInt(saved.version)!==(expectedVersion===null?1n:BigInt(expectedVersion)+1n))
        throw Error("Inventory transfer receipt could not be reconciled. Retain the original command ID.");
      return saved;
    },
    async requisitionCommand(commandId:string,id:string,action:RequisitionAction,expectedVersion:string|null,record:RequisitionInput|{quantity:string}|Record<string,never>={}):Promise<RequisitionRecord> {
      const row=await rpc("inventory_requisition_command_v1",{p_command_id:commandId,p_id:id,p_action:action,p_expected_version:expectedVersion,p_record:record},"inventory-requisition-v1",true);
      const saved=validateDocument(object(row.record),"requisition",workspaceId);
      if(row.commandId!==commandId||saved.id!==id||BigInt(saved.version)!==(expectedVersion===null?1n:BigInt(expectedVersion)+1n))
        throw Error("Inventory requisition receipt could not be reconciled. Retain the original command ID.");
      return saved;
    },
    async snapshot(company:CompanyFilter="ALL",afterId:string|null=null,includeArchived=false):Promise<Snapshot> {
      const row=await rpc("inventory_snapshot_v1",{p_company_code:company==="ALL"?null:company,p_after_id:afterId,p_limit:50,p_include_archived:includeArchived},"inventory-snapshot-v1");
      const companies=records(row.companies);
      if(companies.length!==2||new Set(companies.map(x=>x.code)).size!==2||companies.some(x=>!validId(x.id)||!isCompany(x.code)||typeof x.name!=="string")||
        !Number.isSafeInteger(row.activeItemCount)||Number(row.activeItemCount)<0||
        row.transactionMetricsAvailable!==false||(row.nextCursor!==null&&!validId(row.nextCursor)))
        throw Error("Inventory snapshot contract is invalid.");
      const items=records(row.items).map(x=>validateItem(x,workspaceId));
      if(items.length>50||new Set(items.map(x=>x.id)).size!==items.length||
        items.some(x=>(company!=="ALL"&&x.company_code!==company)||(!includeArchived&&x.archived_at!==null)||(afterId!==null&&x.id<=afterId))||
        (row.nextCursor!==null&&(items.length===0||row.nextCursor!==items.at(-1)?.id)))
        throw Error("Inventory page does not match the requested scope.");
      const refs=(key:string)=>records(row[key]).map(x=>validateReference(x,workspaceId));
      const locations=refs("locations");
      if(locations.some(x=>!isCompany(x.company_code)||(company!=="ALL"&&x.company_code!==company)))
        throw Error("Inventory location scope is invalid.");
      return {contract:"inventory-snapshot-v1",workspaceId,actorId:userId,companies:companies as CompanyRecord[],
        categories:refs("categories"),units:refs("units"),suppliers:refs("suppliers"),locations,items,
        nextCursor:row.nextCursor as string|null,activeItemCount:Number(row.activeItemCount),transactionMetricsAvailable:false};
    },
    async saveItem(id:string,expectedVersion:number|null,record:ItemInput):Promise<Item> {
      const result=await rpc("inventory_save_item_v1",{p_id:id,p_expected_version:expectedVersion,p_record:record},"inventory-item-v1",true);
      const saved=validateItem(object(result.record),workspaceId);
      if(saved.id!==id||saved.company_code!==record.company_code||saved.version!==(expectedVersion??0)+1||saved.archived_at!==null)
        throw Error("Inventory save receipt could not be reconciled. Refresh before retrying.");
      return saved;
    },
    async archiveItem(id:string,expectedVersion:number):Promise<Item> {
      const result=await rpc("inventory_archive_item_v1",{p_id:id,p_expected_version:expectedVersion},"inventory-item-v1",true);
      const saved=validateItem(object(result.record),workspaceId);
      if(saved.id!==id||saved.version!==expectedVersion+1||!saved.archived_at)throw Error("Inventory archive receipt could not be reconciled. Refresh before retrying.");
      return saved;
    },
    async saveReference(kind:ReferenceKind,id:string,expectedVersion:number|null,record:ReferenceInput):Promise<ReferenceRecord> {
      const result=await rpc("inventory_save_reference_v1",{p_kind:kind,p_id:id,p_expected_version:expectedVersion,p_record:record},"inventory-reference-v1",true);
      const saved=validateReference(object(result.record),workspaceId);
      if(result.kind!==kind||saved.id!==id||saved.version!==(expectedVersion??0)+1)throw Error("Inventory reference receipt could not be reconciled. Refresh before retrying.");
      return saved;
    },
  };
}
export type NativeInventoryRepository=ReturnType<typeof createNativeInventoryRepository>;
export function inventoryErrorMessage(error:unknown) {
  const e=error as {code?:string;status?:number;message?:string}|null;
  if((e?.code==="PT409"||e?.status===409)&&e.message==="Physical count is below reserved stock")return "Physical count is below reserved stock. Resolve reservations before reconciling.";
  if((e?.code==="PT409"||e?.status===409)&&e.message==="Receipt exceeds outstanding purchase quantity")return "Received quantity exceeds the outstanding purchase quantity.";
  if(e?.code==="23505"&&e.message?.includes("inventory_purchase_receipt_ref"))return "This delivery reference has already been received for this purchase. Check its receipt history.";
  if(e?.code==="23505")return "A record already uses this name, SKU or identifier. Choose a different value.";
  if(e?.code==="23503")return "A selected reference is no longer available or belongs to another company. Refresh and select it again.";
  if((e?.code==="PT409"||e?.status===409)&&["Insufficient available stock","Insufficient available or reserved stock"].includes(e.message??""))
    return "Insufficient available stock. Check the available quantity and existing reservations.";
  if(e?.code==="PT409"||e?.status===409)return "This record changed in another session. Refresh before editing again.";
  if(e?.status===401||e?.status===403||e?.code==="42501")return "Your current CRM session or workspace is unavailable. Reopen Inventory.";
  if(e?.code==="PGRST202"||e?.status===404)return "The native Inventory service is not activated. No demonstration records are used.";
  if(e?.code==="23514"||e?.code==="22023"||e?.code==="22P02")return "Check the submitted values and try again.";
  return "Inventory could not complete the request. Refresh to confirm the current records before retrying.";
}
export function referencePath(rows:ReferenceRecord[],id:string|null|undefined):string {
  if(!id)return "Not assigned";
  const names:string[]=[];const visited=new Set<string>();
  let current:string|null|undefined=id;
  while(current&&!visited.has(current)){
    visited.add(current);
    const row=rows.find(x=>x.id===current);
    if(!row)return "Unavailable reference";
    names.unshift(row.name);current=row.parent_id;
  }
  return current?"Invalid hierarchy":names.join(" / ");
}
