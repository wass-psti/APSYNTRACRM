import {ApiError} from '../../session.js';
import {MATERIAL_SOURCING_BOARD_ID,MATERIAL_SOURCING_GROUP} from '../../material-sourcing-schema-plan.js';
import {WORK_MANAGEMENT_WORKSPACE_ID} from '../../workspace-identity.js';

const fields=new Map([
 ['915dea1d-1020-4145-b92b-2d3e6c9e8d9d',['Quantity','number']],
 ['df7cd0aa-b8cf-4270-bda3-74d8a77ee391',['Source Type','dropdown']],
 ['2e352c27-b36a-47bf-8bb3-915fa96145e8',['Material description','long_text']],
 ['a6058349-5c17-4bc3-be68-88602eb84e96',['Brand','text']],
 ['8c2e21ac-4df8-47a3-8d61-ddfd6bbd8abf',['RFQ Ref No','text']],
 ['0645d313-9384-4c1f-9931-4dfb4e7bba59',['Date required','date']],
 ['c48bc718-49a4-49c5-a813-76c0ad1dd276',['Leadtime in Weeks','number']]
]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const invalid=()=>{throw new ApiError('Material Sourcing entry response is incomplete or changed. Refresh to retry.',409);};
const sessionRenewed=Symbol('same-user session renewed');
const denied=()=>{throw new ApiError('Material Sourcing application access changed.',403);};
const nonnegative=value=>Number.isSafeInteger(value)&&value>=0;
const compare=(a,b)=>a.position-b.position||(a.id<b.id?-1:a.id>b.id?1:0);
const validTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));

/** No client-granted permission: every entry and refresh uses the signed RPC.
 * Existing independent board viewers keep the established full board read.
 * Ordinary-only users never call generic board readers or commercial services. */
export async function readMaterialSourcingEntry(options){
 for(let attempt=0;attempt<2;attempt++){
  try{return await readEntrySnapshot(options);}
  catch(error){if(error!==sessionRenewed)throw error;}
 }
 throw new ApiError('The session is refreshing. Try opening Material Sourcing again.',409);
}
async function readEntrySnapshot({api,auth,userId,workspaceId,readFullBoard,isCurrent=()=>true}){
 if(!uuid.test(userId||'')||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)denied();
 const token=auth.accessToken;
 const check=()=>{
  if(!isCurrent()||!auth.isSignedIn||auth.userId!==userId)denied();
  if(auth.accessToken!==token)throw sessionRenewed;
 };
 // Some signed RPCs renew the same session before returning a result.
 // Restart from page one instead of mixing pages or reporting revocation.
 const read=async work=>{
  try{return await work();}
  catch(error){check();throw error;}
 };
 const rpc=(name,args)=>read(()=>api.rpc(name,args));
 check();
 const items=[],values=[],seen=new Set();
 let cursor=null,columns=null,counts=null,role=null,board=null,roleCapabilities=null,materialRole=null,materialBoardView=false,materialRequestorRegisterCreate=false;
 while(true){
  const page=await rpc('mrh_native_ordinary_page',{p_after_position:cursor?.position??null,p_after_id:cursor?.id??null,p_limit:200});
  check();
  if(page?.contract!=='mrh-native-ordinary-v1'||page.userId!==userId||page.workspaceId!==workspaceId||
     !['ADMIN','Admin','REQUESTOR','APPROVER','WAREHOUSE','VIEWER'].includes(page.role)||
     typeof page.boardView!=='boolean'||page.board?.id!==MATERIAL_SOURCING_BOARD_ID||
     page.board.workspace_id!==workspaceId||page.board.name!=='Material Request Hub'||page.board.status!=='active'||
     !Array.isArray(page.groups)||page.groups.length!==1||page.groups[0].id!==MATERIAL_SOURCING_GROUP.id||
     page.groups[0].board_id!==MATERIAL_SOURCING_BOARD_ID||page.groups[0].title!==MATERIAL_SOURCING_GROUP.title)invalid();
  // The first signed receipt has verified independent Board VIEW. The full
  // Board snapshot and optional MRH bootstrap are independently authorized.
  // Keep the fresh Material snapshot semantics without evicting shared context.
  let fullRead=null;
  if(!cursor&&page.boardView){
   api.invalidateBoardCache?.(MATERIAL_SOURCING_BOARD_ID,{invalidateContext:false});
   fullRead=read(readFullBoard).then(data=>({data}),error=>({error}));
  }
  if(!roleCapabilities){
   let bootstrap=null,roleLookupUnavailable=false;
   try{bootstrap=await rpc('material_request_hub_bootstrap',{p_workspace_id:workspaceId});}
   catch(error){
    check();
    // The signed native-entry contract remains authoritative for application
    // access. A missing separate MRH domain role must not block that route;
    // existing board VIEW/EDIT context continues to govern board features.
    if(error?.status===403){
     roleCapabilities=[];materialRole=null;materialBoardView=page.boardView;roleLookupUnavailable=true;
    }else throw error;
   }
   check();
   if(!roleLookupUnavailable){
    if(!bootstrap)invalid();
    const bootstrapRole=String(bootstrap?.role||'').toUpperCase();
    const allowedRoles=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);
    const allowedCapabilities=new Set(['view','create','edit','approve','reject','release','comment','attach','admin']);
    if(bootstrap?.workspaceId!==workspaceId||!allowedRoles.has(bootstrapRole)||
       !Array.isArray(bootstrap.capabilities)||
       bootstrap.capabilities.some(value=>!allowedCapabilities.has(value))||
       new Set(bootstrap.capabilities).size!==bootstrap.capabilities.length)invalid();
    roleCapabilities=[...bootstrap.capabilities];
    materialRole=bootstrapRole;
    materialRequestorRegisterCreate=bootstrapRole==='REQUESTOR'&&bootstrap.registerCreate===true;
    materialBoardView=page.boardView;
   }
  }else if(materialBoardView!==page.boardView)invalid();
  if(!cursor&&page.boardView){
   const result=await fullRead;
   check();
   if(result.error)throw result.error;
   const full=result.data;
   if(full?.board?.id!==MATERIAL_SOURCING_BOARD_ID||full.board.workspace_id!==workspaceId)invalid();
   // A second signed entry receipt prevents a grant revoked during full read
   // from being treated as a current application entry.
   const receipt=await rpc('mrh_native_ordinary_page',{p_after_position:null,p_after_id:null,p_limit:1});
   check();
   if(receipt?.contract!=='mrh-native-ordinary-v1'||receipt.userId!==userId||
      receipt.workspaceId!==workspaceId||receipt.role!==page.role||receipt.boardView!==true||
      receipt.board?.id!==MATERIAL_SOURCING_BOARD_ID)denied();
   return {...full,materialEntryMode:'board',materialRole,materialCapabilities:roleCapabilities,materialRequestorRegisterCreate,materialBoardView:true};
  }
  if(page.boardView||!Array.isArray(page.columns)||!Array.isArray(page.items)||
     !Array.isArray(page.values)||typeof page.has_more!=='boolean')invalid();
  const c=page.counts;
  if(!c||![c.total_count,c.active_count,c.archived_count].every(nonnegative)||
     c.active_count+c.archived_count!==c.total_count)invalid();
  const ids=new Set();
  const normalized=page.columns.map(column=>{
   const field=fields.get(column?.id);
   if(!field||ids.has(column.id)||column.name!==field[0]||column.data_type!==field[1]||
      column.visible!==true||column.system_key!==null||typeof column.column_key!=='string'||
      !nonnegative(column.position))invalid();
   ids.add(column.id);
   return {id:column.id,name:column.name,data_type:column.data_type,column_key:column.column_key,
    position:column.position,system_key:null,visible:true};
  });
  if(columns&&(JSON.stringify(columns)!==JSON.stringify(normalized)||JSON.stringify(counts)!==JSON.stringify(c)||role!==page.role))invalid();
  columns=normalized;counts=c;role=page.role;
  board={id:MATERIAL_SOURCING_BOARD_ID,workspace_id:workspaceId,name:'Material Request Hub',status:'active'};
  const pageIds=new Set();
  let previous=cursor;
  if(page.items.length>200)invalid();
  for(const item of page.items){
   if(!uuid.test(item?.id||'')||seen.has(item.id)||item.board_id!==board.id||item.group_id!==MATERIAL_SOURCING_GROUP.id||
      typeof item.title!=='string'||!item.title.trim()||!nonnegative(item.position)||
      !validTime(item.created_at)||!validTime(item.updated_at)||
      (item.archived_at!==null&&!validTime(item.archived_at))||(previous&&compare(item,previous)<=0))invalid();
   seen.add(item.id);pageIds.add(item.id);previous=item;
   items.push({id:item.id,board_id:item.board_id,group_id:item.group_id,title:item.title,
    position:item.position,archived_at:item.archived_at,created_at:item.created_at,updated_at:item.updated_at});
  }
  const pairs=new Set();
  for(const cell of page.values){
   const field=fields.get(cell?.column_id),key=cell?.item_id+':'+cell?.column_id;
   if(!pageIds.has(cell?.item_id)||!ids.has(cell.column_id)||pairs.has(key)||
      (field[1]==='number'?!Number.isFinite(cell.value):typeof cell.value!=='string'))invalid();
   pairs.add(key);
   values.push({item_id:cell.item_id,column_id:cell.column_id,value:cell.value});
  }
  if(items.length>counts.total_count)invalid();
  if(!page.has_more){
   if(page.next_cursor!==null||items.length!==counts.total_count||
      items.filter(item=>item.archived_at===null).length!==counts.active_count)invalid();
   break;
  }
  if(!previous||!page.items.length||items.length>=counts.total_count||
     page.next_cursor?.id!==previous.id||page.next_cursor?.position!==previous.position)invalid();
  cursor={id:previous.id,position:previous.position};
 }
 check();
 return {board,groups:[{id:MATERIAL_SOURCING_GROUP.id,title:MATERIAL_SOURCING_GROUP.title,board_id:board.id}],
  columns,items,values,members:[],pagination:{has_more:false,total_count:counts.total_count},
  materialEntryMode:'ordinary',materialRole,materialCapabilities:roleCapabilities,materialRequestorRegisterCreate,materialBoardView};
}
export const ordinaryMaterialEntry=detail=>detail?.materialEntryMode==='ordinary';
