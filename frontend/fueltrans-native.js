import {mountFuelTrans} from './fueltrans/app.js?v=cp-ft-ui-28-20261225-cp-cache-station-reveal-01-cp-ws-app-roles-05-pages-08';
import {ensureFuelTransFonts} from './fueltrans/document-fonts31.js';
import {connectFuelTrans} from './fueltrans/supabase-client.js';
import {registeredRoleNameMap} from './registered-role-name.js';
import {ProfileAvatarClient} from './profile-avatar-client.js';
import {mountAvatarImages} from './profile-avatar.js';
let mounted=null;
/** Retain form state across host redraws, dispose on identity/workspace/board exit. */
export function syncFuelTrans({container,auth,api,boardId,workspaceId,userId,route='dashboard',base=null,refresh=false,onMutation,onNavigation}){
 const key=[boardId,workspaceId,userId].join(':');
 if(mounted&&(!container||mounted.key!==key)){
  mounted.dispose();mounted.disconnect();mounted=null;
 }
 if(!container)return;
 if(mounted){if(!container.contains(mounted.element))container.append(mounted.element);if(refresh)mounted.refresh();return;}
 // CP-FT-TYPE-31: @font-face is ignored inside a shadow tree, so the typefaces
 // are registered on the document; the shadow root only consumes the families.
 ensureFuelTransFonts(new URL('./fueltrans/typography31.css?v=cp-ft-create-33a-20261216',import.meta.url).href);
 const element=document.createElement('section');
 element.setAttribute('aria-label','FuelTrans application');
 const shadow=element.attachShadow({mode:'open'});
 const stylesheet=document.createElement('link');stylesheet.rel='stylesheet';
 stylesheet.href=new URL('./fueltrans/styles.css?v=cp-ft-create-33a-20261216',import.meta.url).href;
 const referenceStyles=document.createElement('link');referenceStyles.rel='stylesheet';
 referenceStyles.href=new URL('./fueltrans/reference-design.css',import.meta.url).href;
 const operationalStyles=document.createElement('link');operationalStyles.rel='stylesheet';
 operationalStyles.href=new URL('./fueltrans/operational-design02.css?v=cp-crm-fluid-layout-fueltrans-01',import.meta.url).href;
 const stationStyles=document.createElement('link');stationStyles.rel='stylesheet';
 stationStyles.href=new URL('./fueltrans/station-design03.css',import.meta.url).href;
 const reconcileStyles=document.createElement('link');reconcileStyles.rel='stylesheet';
 reconcileStyles.href=new URL('./fueltrans/station-reconcile04.css',import.meta.url).href;
 const queueStyles=document.createElement('link');queueStyles.rel='stylesheet';
 queueStyles.href=new URL('./fueltrans/queue-reference26.css?v=cp-ft-create-33a-20261216',import.meta.url).href;
 const analyticsStyles=document.createElement('link');analyticsStyles.rel='stylesheet';
 analyticsStyles.href=new URL('./fueltrans/analytics-audit01.css',import.meta.url).href;
 const rolesStyles=document.createElement('link');rolesStyles.rel='stylesheet';
 rolesStyles.href=new URL('./fueltrans/roles01.css?v=cp-ft-shift-attendance-47-20261217',import.meta.url).href;
 const motionStyles=document.createElement('link');motionStyles.rel='stylesheet';
 motionStyles.href=new URL('./fueltrans/view-motion32.css?v=cp-ft-create-33a-20261216',import.meta.url).href;
 const stationModalStyles=document.createElement('link');stationModalStyles.rel='stylesheet';
 stationModalStyles.href=new URL('./fueltrans/station-modal38.css?v=cp-ft-station-modal-38-20261216',import.meta.url).href;
 const createFormStyles=document.createElement('link');createFormStyles.rel='stylesheet';
 createFormStyles.href=new URL('./fueltrans/create-form33.css?v=cp-ft-batch-20261219',import.meta.url).href;
 const loaderStyles=document.createElement('link');loaderStyles.rel='stylesheet';
 loaderStyles.href=new URL('./board-loading.css?v=cp-crm-splash-02',import.meta.url).href;
 const loaderMarkStyles=document.createElement('link');loaderMarkStyles.rel='stylesheet';
 loaderMarkStyles.href=new URL('./initialization-core.css?v=cp-crm-splash-02',import.meta.url).href;
 const layoutStyles=document.createElement('link');layoutStyles.rel='stylesheet';
 layoutStyles.href=new URL('./fueltrans/layout39.css?v=cp-ft-layout-ticketid-39b-20261216',import.meta.url).href;
 const shellStyles=document.createElement('link');shellStyles.rel='stylesheet';
 shellStyles.href=new URL('./fueltrans/shell46.css?v=cp-ft-shell-46-20261217-sticky-01',import.meta.url).href;
 const clientBrandStyles=document.createElement('link');clientBrandStyles.rel='stylesheet';
 clientBrandStyles.href=new URL('./fueltrans/client-brand39.css?v=cp-ft-layout-ticketid-39b-20261216',import.meta.url).href;
 const adminStyles=document.createElement('link');adminStyles.rel='stylesheet';
 adminStyles.href=new URL('./fueltrans/administration39.css',import.meta.url).href;
 const ui27Styles=document.createElement('link');ui27Styles.rel='stylesheet';
 ui27Styles.href=new URL('./fueltrans/ui27.css?v=cp-ft-ui-28-20261225',import.meta.url).href;
 const root=document.createElement('div');root.className='ft-root';shadow.append(stylesheet,referenceStyles,operationalStyles,stationStyles,reconcileStyles,queueStyles,analyticsStyles,rolesStyles,motionStyles,createFormStyles,stationModalStyles,layoutStyles,clientBrandStyles,shellStyles,loaderMarkStyles,loaderStyles,adminStyles,ui27Styles,root);container.replaceChildren(element);
 const appBase=base||('#/boards/'+boardId+'/fueltrans');
 const context={auth,api,boardId,workspaceId,userId,onMutation,
  isCurrent:()=>element.isConnected&&auth.userId===userId&&
   (location.hash===appBase||location.hash.startsWith(appBase+'/'))};
 const disconnect=connectFuelTrans(context);
 const readRegisteredNames=async()=>{
  if(!context.isCurrent())return new Map();
  try{
   const snapshot=await api.rpc('apsyntra_role_user_management_snapshot',{p_workspace_id:workspaceId});
   return context.isCurrent()?registeredRoleNameMap(snapshot,workspaceId):new Map();
  }catch{return new Map();} // Domain-only admins keep their existing editor without broader profile authority.
 };
 // CP-FT-ROLES-01: members' APSYNTRA CRM profile pictures (signed, short-lived URLs).
 let avatarClient=null;
 try{if(typeof auth?.token==='function'&&typeof auth?.refresh==='function'&&typeof auth?.authorized==='function')avatarClient=new ProfileAvatarClient({auth});}catch{avatarClient=null;}
 const hydrateAvatars=target=>avatarClient&&context.isCurrent()?mountAvatarImages(target,avatarClient,null,null):undefined;
 const dispose=mountFuelTrans(root,{workspaceId,route,base:appBase,readRegisteredNames,hydrateAvatars,
  onNavigation:snapshot=>{if(context.isCurrent())onNavigation?.(snapshot,{userId,workspaceId,boardId});}});
 mounted={key,element,root,disconnect,dispose,refresh:()=>root.dispatchEvent(new Event('apsyntra:refresh'))};
}

/** Reuse the mounted portal only for the current signed CRM scope. */
syncFuelTrans.navigate=({boardId,workspaceId,userId,route})=>{
 const key=[boardId,workspaceId,userId].join(':');
 return mounted?.key===key&&mounted.element.isConnected?mounted.dispose.navigate(route):false;
};
