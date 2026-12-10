import {createNativeSearchAdapter,createSnapshotReader} from './global-search-adapters.js';
import {readPaseoManagement as readPaseoManagementDefault} from './apps/Paseo/native-admin.js';

const clean=value=>String(value??'').replace(/\s+/g,' ').trim().slice(0,240);
const terms=query=>clean(query).toLocaleLowerCase().split(/\s+/).filter(Boolean);
const matches=(query,fields)=>{
 const words=terms(query),values=fields.map(value=>String(value??'').toLocaleLowerCase());
 return words.length>0&&words.every(word=>values.some(value=>value.includes(word)));
};
async function signedScope(auth,api,userId,workspaceId){
 const [user,context]=await Promise.all([auth.getVerifiedUser(),api.context()]);
 if(!auth.isSignedIn||auth.userId!==userId||user?.id!==userId||
    context?.user_id!==userId||context?.workspace_id!==workspaceId)
  throw new Error('Signed native-search workspace context changed.');
 return {userId,workspaceId};
}
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
async function inventoryPage(api,userId,workspaceId,afterId=null){
 const response=await api.rpc('inventory_snapshot_v1',{
  p_workspace_id:workspaceId,p_company_code:'ALL',p_after_id:afterId,p_limit:50,p_include_archived:false
 });
 if(!response||response.contract!=='inventory-snapshot-v1'||response.actorId!==userId||
    response.workspaceId!==workspaceId||!Array.isArray(response.items)||response.items.length>50||
    !Number.isSafeInteger(response.activeItemCount)||response.activeItemCount<0||
    response.transactionMetricsAvailable!==false||
    !(response.nextCursor===null||uuid(response.nextCursor))||
    !Array.isArray(response.companies)||response.companies.length!==2||
    new Set(response.companies.map(company=>company.code)).size!==2||
    response.companies.some(company=>!uuid(company.id)||!['WASS','PSTI'].includes(company.code)))
  throw new Error('Inventory search snapshot does not match the signed workspace contract.');
 const seen=new Set();
 for(let index=0;index<response.items.length;index++){
  const item=response.items[index];
  if(!uuid(item?.id)||item.workspace_id!==workspaceId||!['WASS','PSTI'].includes(item.company_code)||
     typeof item.sku!=='string'||typeof item.name!=='string'||typeof item.description!=='string'||
     !Number.isSafeInteger(item.version)||item.version<1||item.archived_at!==null||
     !Array.isArray(item.identifiers)||item.identifiers.some(identifier=>
      !identifier||!['barcode','qr'].includes(identifier.kind)||typeof identifier.value!=='string')||
     seen.has(item.id)||(afterId!==null&&item.id<=afterId)||
     (index>0&&item.id<=response.items[index-1].id))
   throw new Error('Inventory search item is invalid or outside the requested page.');
  seen.add(item.id);
 }
 if(response.nextCursor!==null&&(!response.items.length||response.nextCursor!==response.items.at(-1).id))
  throw new Error('Inventory search cursor does not match the returned page.');
 return response;
}
async function inventoryItems(api,userId,workspaceId){
 const items=[];
 let afterId=null,pages=0;
 do{
  const page=await inventoryPage(api,userId,workspaceId,afterId);
  items.push(...page.items);
  afterId=page.nextCursor;
  pages++;
 }while(afterId&&pages<4&&items.length<200);
 return items;
}
async function inventoryItemLabel(api,userId,workspaceId,recordId){
 if(!uuid(recordId))throw new TypeError('Invalid Inventory item identifier.');
 const response=await api.rpc('inventory_item_labels_v1',{
  p_workspace_id:workspaceId,p_item_ids:[recordId]
 });
 if(!response||response.contract!=='inventory-item-labels-v1'||response.actorId!==userId||
    response.workspaceId!==workspaceId||!Array.isArray(response.records)||response.records.length>1||
    response.records.some(row=>row.id!==recordId||!['WASS','PSTI'].includes(row.company_code)||
     typeof row.sku!=='string'||typeof row.name!=='string'))
  throw new Error('Inventory item detail does not match the signed workspace contract.');
 return response.records[0]||null;
}

export function createOperationalSearchAdapters({auth,api,readPaseoManagement=readPaseoManagementDefault}={}){
 if(!auth||!api||typeof api.rpc!=='function'||typeof readPaseoManagement!=='function')
  throw new TypeError('Signed Inventory and Paseo clients are required.');
 const inventorySnapshot=createSnapshotReader(({userId,workspaceId})=>
  inventoryItems(api,userId,workspaceId),{ttlMs:8000,maxEntries:4});
 const inventory=createNativeSearchAdapter({
  id:'inventory-items',applicationId:'inventory',name:'WASS/PSTI Inventory',
  recordType:'Inventory item',
  read:async(query,context={})=>{
   const scope=await signedScope(auth,api,context.userId,context.workspaceId);
   const snapshot=await inventorySnapshot(scope);
   return snapshot.filter(item=>matches(query,[
    item.sku,item.name,item.description,item.company_code,
    ...(Array.isArray(item.identifiers)?item.identifiers.map(identifier=>identifier.value):[])
   ])).slice(0,Math.min(20,context.limit||20));
  },
  getId:row=>row.id,
  getTitle:row=>row.name||row.sku||'Inventory item',
  getSubtitle:row=>[row.sku,row.company_code].filter(Boolean).join(' · '),
  getExcerpt:row=>row.description||'',
  getSearchFields:row=>[row.sku,row.name,row.description,row.company_code,
   ...(Array.isArray(row.identifiers)?row.identifiers.map(identifier=>identifier.value):[])],
  getHref:()=> '#/inventory'
 });
 const paseo=createNativeSearchAdapter({
  id:'paseo-reservations',applicationId:'paseo',name:'Paseo de Lomboy',
  recordType:'Reservation',
  read:async(query,context={})=>{
   await signedScope(auth,api,context.userId,context.workspaceId);
   const token=await auth.token();
   const result=await readPaseoManagement(token,{query:clean(query).slice(0,120)});
   if(result?.status==='DENIED')return [];
   if(result?.status!=='VERIFIED'||!Array.isArray(result.reservations))
    throw new Error('Paseo reservation search is unavailable.');
   return result.reservations.filter(row=>matches(query,[row.id,row.name,row.bookingStatus,row.paymentStatus]))
    .slice(0,Math.min(20,context.limit||20));
  },
  getId:row=>row.id,
  getTitle:row=>row.name||'Reservation',
  getSubtitle:row=>[row.bookingStatus,row.paymentStatus].filter(Boolean).join(' · '),
  getExcerpt:row=>row.id,
  getSearchFields:row=>[row.id,row.name,row.bookingStatus,row.paymentStatus],
  getHref:()=> '#/paseo'
 });
 return Object.freeze([inventory,paseo]);
}

export async function readOperationalSearchRecordDetail({applicationId,recordId,auth,api,workspaceId,
 readPaseoManagement=readPaseoManagementDefault}={}){
 if(!auth||!api||typeof recordId!=='string'||!recordId||recordId.length>180)
  throw new TypeError('Invalid Inventory or Paseo detail request.');
 const userId=auth.userId;
 await signedScope(auth,api,userId,workspaceId);
 if(applicationId==='inventory'){
  const item=await inventoryItemLabel(api,userId,workspaceId,recordId);
  if(!item)throw new Error('The Inventory item is no longer available.');
  return item;
 }
 if(applicationId==='paseo'){
  const token=await auth.token();
  const result=await readPaseoManagement(token,{query:recordId});
  if(result?.status==='DENIED')throw new Error('The Paseo reservation is no longer available.');
  const reservation=result?.reservations?.find(row=>row.id===recordId);
  if(!reservation)throw new Error('The Paseo reservation is no longer available.');
  return reservation;
 }
 throw new Error('Unsupported Inventory or Paseo record.');
}
