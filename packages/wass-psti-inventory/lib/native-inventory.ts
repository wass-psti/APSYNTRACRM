// Native master-data contract. Uses the existing signed CRM API only.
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
  if(e?.code==="23505")return "A record already uses this name, SKU or identifier. Choose a different value.";
  if(e?.code==="23503")return "A selected reference is no longer available or belongs to another company. Refresh and select it again.";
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
