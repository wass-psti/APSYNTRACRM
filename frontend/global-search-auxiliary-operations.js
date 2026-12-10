import {createNativeSearchAdapter,createSnapshotReader} from './global-search-adapters.js';
import {createNativeInventoryRepository} from '../packages/wass-psti-inventory/lib/native-inventory.ts';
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
function inventoryRepository(api,userId,workspaceId){
 return createNativeInventoryRepository({api,userId,workspaceId,signal:new AbortController().signal});
}

export function createOperationalSearchAdapters({auth,api,readPaseoManagement=readPaseoManagementDefault}={}){
 if(!auth||!api||typeof api.rpc!=='function'||typeof readPaseoManagement!=='function')
  throw new TypeError('Signed Inventory and Paseo clients are required.');
 const inventorySnapshot=createSnapshotReader(async({userId,workspaceId})=>{
  const repository=inventoryRepository(api,userId,workspaceId);
  const items=[];
  let afterId=null,pages=0;
  do{
   const page=await repository.snapshot('ALL',afterId,false);
   items.push(...page.items);
   afterId=page.nextCursor;
   pages++;
  }while(afterId&&pages<4&&items.length<200);
  return items;
 },{ttlMs:8000,maxEntries:4});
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
   const result=await readPaseoManagement(token,{query:clean(query)});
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
  const repository=inventoryRepository(api,userId,workspaceId);
  const labels=await repository.itemLabels([recordId]);
  const item=labels.find(row=>row.id===recordId);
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
