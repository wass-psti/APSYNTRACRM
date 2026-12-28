// Compare the complete, ordered page projection. Object key order carries no meaning.
function sameProjection(a,b){
 if(Object.is(a,b))return true;
 if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameProjection(a[key],b[key]));
}

export function isRegistryRefreshDenied(error){
 return [401,403].includes(error?.status)||["42501","28000","PL_ACCESS_CHANGED"].includes(error?.code);
}

export function registryRefreshBlocked(root,editedForms){
 if(!root?.isConnected||root.ownerDocument?.visibilityState==="hidden"||root.ownerDocument?.defaultView?.navigator?.onLine===false)return true;
 const focused=root.getRootNode()?.activeElement??root.ownerDocument?.activeElement;
 return !!(root.querySelector("dialog[open], [aria-busy='true']")||
  [...editedForms].some(form=>form.isConnected)||
  (root.contains(focused)&&focused?.closest?.("input,textarea,select,[contenteditable='true']")));
}

// Read the exact loaded page once. No foreground reload, timer, recovery or write.
export function createRegistryRefresh({getCurrent,apply}){
 let busy=false;
 return async function refreshQuiet(canApply=()=>true){
  const current=getCurrent();
  const valid=()=>canApply()&&getCurrent()===current&&current?.eligible();
  if(busy||!valid())return false;
  busy=true;
  try{
   const result=await current.read();
   if(!valid())return false;
   const next={loading:false,items:result.items,cursor:result.nextCursor,actor:result.actor,error:"",loadedKey:current.state.loadedKey};
   if(sameProjection(current.state,next))return false;
   apply(next);
   return true;
  }catch(error){
   if(!valid())return false;
   if(!isRegistryRefreshDenied(error))throw error;
   apply({loading:false,items:[],cursor:null,actor:null,error:"Project Leads data unavailable. Reopen the application or retry."});
   return true;
  }finally{busy=false;}
 };
}
