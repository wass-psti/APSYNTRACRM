import {showApplicationLoading} from './board/presentation/loading.js?v=cp-crm-splash-02';
import { WORK_MANAGEMENT_WORKSPACE_ID } from './workspace-identity.js';
import {parseInventoryView} from './inventory-route.js';
export {INVENTORY_SECTION,INVENTORY_ROUTE} from './inventory-route.js';
export const INVENTORY_HOST_MARKUP='<div id="inventory-native-host"></div>';

async function loadRenderer(container,signal) {
  const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
  const link=container.ownerDocument.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('./inventory-generated/inventory-host.css?v=cp-inv-crm-02a3-cp-crm-app-sidebar-01j-cp-crm-interaction-perf-01c-cp-global-refresh-02f',import.meta.url).href;
  const ready=new Promise((resolve,reject)=>{
    const finish=(error)=>{link.onload=null;link.onerror=null;signal.removeEventListener('abort',abort);error?reject(error):resolve();};
    const abort=()=>finish(Error('Inventory mount cancelled.'));
    link.onload=()=>finish();link.onerror=()=>finish(Error('Inventory stylesheet failed to load.'));
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });
  const target=container.ownerDocument.createElement('div');
  // The splash sits in the light DOM, so the CRM stylesheet draws it through a slot.
  showApplicationLoading(container);
  shadow.replaceChildren(link,container.ownerDocument.createElement('slot'));
  await ready;
  const url=new URL('./inventory-generated/inventory-host.js?v=cp-inv-crm-02a3-cp-crm-app-sidebar-01j-cp-crm-interaction-perf-01c-cp-global-refresh-02f',import.meta.url).href;
  const {mountInventory}=await import(/* @vite-ignore */ url);
  if(!signal.aborted){container.replaceChildren();shadow.replaceChildren(link,target);}
  return {target,mountInventory};
}
export function createInventoryHostSync({load=loadRenderer}={}) {
  let active=null;
  function dispose() {
    const previous=active;active=null;
    previous?.controller.abort();
    try{previous?.mounted?.dispose();}catch(error){console.error('[Inventory] disposal failed',error);}
    previous?.container?.shadowRoot?.replaceChildren();
    previous?.container?.querySelector?.(':scope > .apx-loader')?.remove();
  }
  function sync({container,auth,api,userId,workspaceId,onViewChange}={}) {
    if(!container||!auth?.isSignedIn||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID||typeof api?.rpc!=='function'){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.userId===userId&&active.auth===auth&&active.api===api&&active.workspaceId===workspaceId)return active.ready;
    dispose();
    const current={container,auth,api,userId,workspaceId,mounted:null,ready:null,controller:new AbortController()};active=current;
    const valid=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(async()=>{
      const {target,mountInventory}=await load(container,current.controller.signal);
      if(!valid())return false;
      // Bind all calls to this host scope. A disposed host cannot issue or consume a receipt.
      const scopedApi={async rpc(name,args,options){
        if(!valid())throw Error('Inventory workspace changed.');
        const result=await api.rpc(name,args,options);
        if(!valid())throw Error('Inventory workspace changed.');
        return result;
      }};
      current.mounted=mountInventory(target,{api:scopedApi,userId,workspaceId,signal:current.controller.signal},{
        initialView:parseInventoryView(container.ownerDocument.defaultView?.location.hash)??'dashboard',
        onViewChange:view=>{if(valid())onViewChange?.(view);}
      });
      return true;
    }).catch(error=>{
      if(!valid())return false;
      console.error('[Inventory] initialization failed',error);
      dispose();
      const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
      const message=container.ownerDocument.createElement('p');message.setAttribute('role','alert');message.textContent='Inventory could not load. Refresh or reopen the application.';
      shadow.replaceChildren(message);return false;
    });
    return current.ready;
  }
  sync.select=({view,userId,workspaceId})=>{
    const current=active;
    if(!current?.container?.isConnected||!current.auth.isSignedIn||current.auth.userId!==userId||
       current.userId!==userId||current.workspaceId!==workspaceId||!current.mounted)return null;
    return current.mounted.select?.(view)??null;
  };
  sync.refreshQuiet=({userId,workspaceId,canApply=()=>true}={})=>{
    const current=active;
    const valid=()=>active===current&&!!current?.container?.isConnected&&current.auth.isSignedIn&&
      current.auth.userId===userId&&current.userId===userId&&current.workspaceId===workspaceId&&canApply();
    if(!valid()||!current.mounted)return Promise.resolve(false);
    return current.mounted.refreshQuiet?.(valid)??Promise.resolve(false);
  };
  return sync;
}
export const syncInventory=createInventoryHostSync();
