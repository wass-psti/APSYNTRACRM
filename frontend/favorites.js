/**
 * CP-CRM-FAVORITES-01: pinned apps and boards, and recently visited ones, for
 * the signed-in account.
 *
 * Pins live in the database (apsyntra_favorites_read / apsyntra_favorite_set),
 * so they follow the account to every device. Interns on the shared OJT login
 * use one account and therefore share its pins. A copy on this device lets the
 * home page draw at once, and keeps pins working until the migration is
 * applied; those pins are then saved to the account.
 *
 * A pin is a reference, never a permission: every screen shows only the apps
 * and boards the signed navigation already lists.
 */
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const APP=/^app:#\/[a-z0-9][a-z0-9/_-]{0,79}$/;
const BOARD=new RegExp('^board:'+UUID+'$');
const BOARD_HREF=new RegExp('^#/boards/('+UUID+')(?:/|$)');
const MAX_PINS=100,MAX_RECENT=9,REFRESH_MS=60000;
const PREFIX='apsyntra.favorites.v1.';
export const FAVORITES_EVENT='apsyntra:favorites';

const validRef=ref=>typeof ref==='string'&&(APP.test(ref)||BOARD.test(ref));
/** '#/fueltrack?tab=x' and '#/boards/<id>/items' → the app or board they belong to. */
export function favoriteRef(href){
 const route=String(href||'').split('?')[0].replace(/\/$/,'');
 const board=route.match(BOARD_HREF);
 const ref=board?'board:'+board[1]:'app:'+route;
 return validRef(ref)?ref:'';
}
/** The RPC does not exist yet (the migration is applied by hand). */
const notInstalled=error=>{
 const code=String(error?.code||'');
 return code==='PGRST202'||code==='42883'||/could not find the function/i.test(String(error?.message||''));
};

export function createFavorites({storage=null,now=()=>Date.now(),emit=()=>{}}={}){
 let host=null,key='',items=[],recent=[],unsaved=false,readAt=0,reading=null,writes=0;
 const pending=new Set();
 const scope=()=>{
  const value=host?.scope?.();
  return value?.userId&&value?.workspaceId?value:null;
 };
 const keep=()=>{
  if(!key)return;
  try{storage?.setItem(PREFIX+key,JSON.stringify({items,recent,unsaved}));}
  catch{/* A full or blocked store only loses this device's copy. */}
 };
 const changed=()=>{keep();emit();};
 /** Load this account's copy whenever the account or workspace changes. */
 function sync(){
  const current=scope(),next=current?current.userId+'.'+current.workspaceId:'';
  if(next===key)return current;
  key=next;items=[];recent=[];unsaved=false;readAt=0;reading=null;writes=0;pending.clear();
  if(!key)return current;
  try{
   const saved=JSON.parse(storage?.getItem(PREFIX+key)||'null');
   if(Array.isArray(saved?.items))items=[...new Set(saved.items.filter(validRef))].slice(0,MAX_PINS);
   if(Array.isArray(saved?.recent))recent=saved.recent.filter(row=>validRef(row?.ref)&&Number.isFinite(row.at)).slice(0,MAX_RECENT);
   unsaved=saved?.unsaved===true;
  }catch{/* A damaged copy is replaced by the next read. */}
  return current;
 }
 function accept(reply,current){
  if(reply?.contract!=='apsyntra-favorites-v1'||reply.userId!==current.userId||
   reply.workspaceId!==current.workspaceId||!Array.isArray(reply.items))throw Error('Favorites could not be verified.');
  return [...new Set(reply.items.filter(validRef))];
 }
 async function refresh({force=false}={}){
  const current=sync();
  if(!current||typeof host?.rpc!=='function')return;
  if(reading)return reading;
  if(!force&&readAt&&now()-readAt<REFRESH_MS)return;
  const forKey=key,atWrite=writes;
  reading=(async()=>{
   try{
    let server=accept(await host.rpc('apsyntra_favorites_read',{p_workspace_id:current.workspaceId}),current);
    if(key!==forKey)return;
    readAt=now();
    // Pins made before the database change existed: save them to the account once.
    if(unsaved){
     for(const ref of items.filter(ref=>!server.includes(ref))){
      server=accept(await host.rpc('apsyntra_favorite_set',{p_workspace_id:current.workspaceId,p_ref:ref,p_pinned:true}),current);
      if(key!==forKey)return;
     }
     unsaved=false;keep();
    }
    // A star pressed while this was loading wins over the older answer.
    if(writes!==atWrite||pending.size)return;
    if(JSON.stringify(server)!==JSON.stringify(items)){items=server;changed();}
   }catch(error){
    if(key===forKey)readAt=now();
    if(!notInstalled(error))console.warn('[APSYNTRA] Favorites were not refreshed:',error?.message||error);
   }
  })().finally(()=>{if(key===forKey)reading=null;});
  return reading;
 }
 /** Fills or empties the star at once; puts it back if the account could not be updated. */
 async function toggle(href){
  const current=sync(),ref=favoriteRef(href);
  if(!ref||pending.has(ref))return false;
  const pin=!items.includes(ref);
  if(pin&&items.length>=MAX_PINS){host?.onError?.(Error('You can have up to '+MAX_PINS+' favorites.'));return false;}
  const apply=on=>{items=on?[...items.filter(item=>item!==ref),ref]:items.filter(item=>item!==ref);changed();};
  writes++;apply(pin);
  if(!current||typeof host?.rpc!=='function')return true;
  const forKey=key;pending.add(ref);
  try{
   accept(await host.rpc('apsyntra_favorite_set',{p_workspace_id:current.workspaceId,p_ref:ref,p_pinned:pin}),current);
   return true;
  }catch(error){
   if(key!==forKey)return false;
   if(notInstalled(error)){unsaved=true;keep();return true;}
   apply(!pin);
   host?.onError?.(Error('Your favorite was not saved. Check your connection and try again.'));
   return false;
  }finally{if(key===forKey)pending.delete(ref);}
 }
 function visit(href){
  sync();
  const ref=favoriteRef(href);
  if(!ref||ref==='app:#/overview'||ref==='app:#/boards'||ref.startsWith('app:#/settings'))return;
  const last=recent[0];
  if(last?.ref===ref&&now()-last.at<REFRESH_MS)return;
  recent=[{ref,at:now()},...recent.filter(row=>row.ref!==ref)].slice(0,MAX_RECENT);
  changed();
 }
 return {
  configure(next){host=next;sync();emit();},
  refresh,toggle,visit,
  has(href){sync();const ref=favoriteRef(href);return Boolean(ref)&&items.includes(ref);},
  list(){sync();return [...items];},
  recent(){sync();return recent.map(row=>({...row}));},
  person(){sync();return host?.person?.()||null;}
 };
}
let browserStorage=null;
try{browserStorage=globalThis.localStorage||null;}catch{/* Private mode may refuse storage. */}
export const favorites=createFavorites({storage:browserStorage,
 emit:()=>globalThis.window?.dispatchEvent?.(new CustomEvent(FAVORITES_EVENT))});
