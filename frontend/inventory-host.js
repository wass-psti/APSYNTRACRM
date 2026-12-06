import { WORK_MANAGEMENT_WORKSPACE_ID } from './workspace-identity.js';
export const INVENTORY_SECTION='inventory';
export const INVENTORY_ROUTE='#/inventory';
export const INVENTORY_HOST_MARKUP='<div id="inventory-native-host"></div>';

async function loadRenderer(container) {
  const shadow=container.shadowRoot||container.attachShadow({mode:'open'});
  const link=container.ownerDocument.createElement('link');
  link.rel='stylesheet';
  link.href=new URL('./inventory-generated/inventory-host.css?v=cp-inv-crm-01b',import.meta.url).href;
  const ready=new Promise((resolve,reject)=>{link.onload=resolve;link.onerror=()=>reject(Error('Inventory stylesheet failed to load.'));});
  const target=container.ownerDocument.createElement('div');
  shadow.replaceChildren(link,target);
  await ready;
  const url=new URL('./inventory-generated/inventory-host.js?v=cp-inv-crm-01b',import.meta.url).href;
  const {mountInventory}=await import(/* @vite-ignore */ url);
  return {target,mountInventory};
}
export function createInventoryHostSync({load=loadRenderer}={}) {
  let active=null;
  function dispose() {
    const previous=active;active=null;
    previous?.mounted?.dispose();
    previous?.container?.shadowRoot?.replaceChildren();
  }
  return function sync({container,auth,userId,workspaceId}={}) {
    if(!container||!auth?.isSignedIn||auth.userId!==userId||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID){dispose();return Promise.resolve(false);}
    if(active?.container===container&&active.userId===userId&&active.auth===auth)return active.ready;
    dispose();
    const current={container,auth,userId,mounted:null,ready:null};active=current;
    const valid=()=>active===current&&container.isConnected&&auth.isSignedIn&&auth.userId===userId;
    current.ready=Promise.resolve().then(async()=>{
      const {target,mountInventory}=await load(container);
      if(!valid())return false;
      const dark=container.ownerDocument.documentElement.classList.contains('dark')||container.ownerDocument.documentElement.dataset.theme==='dark'||container.ownerDocument.body.classList.contains('dark')||container.ownerDocument.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches;
      current.mounted=mountInventory(target,{initialTheme:dark?'dark':'light'});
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
