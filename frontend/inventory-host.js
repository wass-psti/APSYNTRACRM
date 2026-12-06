import { WORK_MANAGEMENT_WORKSPACE_ID } from './workspace-identity.js';
export const INVENTORY_SECTION='inventory';
export const INVENTORY_ROUTE='#/inventory';
export const INVENTORY_HOST_MARKUP='<div id="inventory-native-host"></div>';

async function loadRenderer(container,signal) {
  const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
  const link=container.ownerDocument.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('./inventory-generated/inventory-host.css?v=cp-inv-crm-01b3',import.meta.url).href;
  const ready=new Promise((resolve,reject)=>{
    const finish=(error)=>{link.onload=null;link.onerror=null;signal.removeEventListener('abort',abort);error?reject(error):resolve();};
    const abort=()=>finish(Error('Inventory mount cancelled.'));
    link.onload=()=>finish();link.onerror=()=>finish(Error('Inventory stylesheet failed to load.'));
    signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
  });
  const target=container.ownerDocument.createElement('div');
  shadow.replaceChildren(link,target);
  await ready;
  const url=new URL('./inventory-generated/inventory-host.js?v=cp-inv-crm-01b3',import.meta.url).href;
  const {mountInventory}=await import(/* @vite-ignore */ url);
  return {target,mountInventory};
}
export function createInventoryHostSync({load=loadRenderer}={}) {
  let active=null;
  function dispose() {
    const previous=active;active=null;
    previous?.controller.abort();
    try{previous?.mounted?.dispose();}catch(error){console.error('[Inventory] disposal failed',error);}
    previous?.container?.shadowRoot?.replaceChildren();
  }
  return function sync({container,auth,userId,workspaceId}={}) {
    if(!container||!auth?.isSignedIn||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.userId===userId&&active.auth===auth)return active.ready;
    dispose();
    const current={container,auth,userId,mounted:null,ready:null,controller:new AbortController()};active=current;
    const valid=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(async()=>{
      const {target,mountInventory}=await load(container,current.controller.signal);
      if(!valid())return false;
      current.mounted=mountInventory(target);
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
  };
}
export const syncInventory=createInventoryHostSync();
