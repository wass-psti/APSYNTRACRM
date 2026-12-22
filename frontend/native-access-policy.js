/** Central access grants preserve the stored application role. The existing
 * versioned, signed membership services remain authoritative.
 * New grants use each application's ordinary non-administrative role.
 */
import { PROJECT_LEADS_APPLICATION } from './apps/ProjectLeads/registration.js';
import { applicationsForWorkspace,isAuxiliaryAccessApplication } from './workspace-application-ownership.js';
export {isAuxiliaryAccessApplication};
export function nativeAccessModuleOptions(legacy, snapshot) {
 const active=legacy.filter(([id])=>id!=='toolbox-issues');
 const base=snapshot?.projectLeadsAccessAvailable===true
  ? [...active, ['project-leads',PROJECT_LEADS_APPLICATION.name]] : active;
 return snapshot?.auxiliaryAccessAvailable===true?
  [...base,...applicationsForWorkspace(snapshot.workspaceId)
   .filter(a=>isAuxiliaryAccessApplication(a.id)).map(a=>[a.id,a.label])]:base;
}
export function nativeAccessRoleOptions(moduleId, legacy) {
 return isAuxiliaryAccessApplication(moduleId)?['access-only']:
  moduleId==='project-leads'?PROJECT_LEADS_APPLICATION.roles:legacy;
}
export const NATIVE_ACCESS_DEFAULTS=Object.freeze({
 'time-tracker':'Employee','fueltrack-plus':'User','tradelink':'User',
 'toolbox-issues':'viewer','fund-released-tracker':'REQUESTOR','fueltrans':'viewer',
 'order-intake':'User','tool-traceability':'USER','material-request-hub':'REQUESTOR',
 'aps-aims':'Viewer','employee-eval':'employee','charter-navigator':'user'
});
const MODULE_KEYS=Object.freeze({
 timetracker:'time-tracker',fueltrack:'fueltrack-plus',tradelink:'tradelink',
 toolbox:'toolbox-issues',frt:'fund-released-tracker',
 fueltrans:'fueltrans',orders:'order-intake',tools:'tool-traceability',
 materials:'material-request-hub',aims:'aps-aims',evaluation:'employee-eval',
 charter:'charter-navigator'
});
export function hasSeparatedNativeAccess(moduleId){
 return isAuxiliaryAccessApplication(moduleId)||moduleId==='project-leads'||Object.hasOwn(NATIVE_ACCESS_DEFAULTS,moduleId);
}
export function nativeRoleModuleForApplication(application){
 return MODULE_KEYS[application?.id]??null;
}
// A legacy Charter Employee row is not an effective role under its signed
// resolver. A first workspace grant uses user and retains the old global row.
export function isIneffectiveCharterLegacy(moduleId,record){
 return moduleId==='charter-navigator'&&record?.role==='Employee'&&record.scopedSource!==true;
}
export function nativeAccessEnabled(moduleId,record,options){
 if(isAuxiliaryAccessApplication(moduleId))return record?.accessOnly===true&&record.enabled===true;
 return record?.enabled===true&&(options.includes(record.role)||record.clientManaged===true);
}
export const NATIVE_SEPARATED_MEMBERSHIP_CONTRACT='cp-native-access-split-02d-v1';
const FUELTRANS_CLIENT_ROLES=Object.freeze(['unioil','aramco','rephil','petron']);
export function isFueltransClientRole(role){return FUELTRANS_CLIENT_ROLES.includes(role);}
export function fueltransClientAccessAllowed(snapshot,record,enabled){
 return snapshot?.fueltransSeparatedAvailable===true&&snapshot?.fueltransClientAccessAvailable===true&&
  record?.moduleId==='fueltrans'&&record.clientManaged===true&&
  (!enabled||!['pending','suspended'].includes(record.status));
}
export function nativeAccessRole(moduleId,record,options,snapshot){
 if(!hasSeparatedNativeAccess(moduleId))throw Error('Unknown native application.');
 if(isAuxiliaryAccessApplication(moduleId)){
  if(snapshot?.auxiliaryAccessAvailable!==true||record?.accessOnly!==true||record.role!=='access-only')
   throw Error('Signed application access assignment is unavailable.');
  return record.role;
 }
 if(moduleId==='project-leads'&&
  (snapshot?.projectLeadsAccessAvailable!==true||!record||!Number.isInteger(record.revision)||record.revision<1))
  throw Error('Project Leads requires an existing signed membership mapping.');
 const role=record&&!isIneffectiveCharterLegacy(moduleId,record)?record.role:NATIVE_ACCESS_DEFAULTS[moduleId];
 if(!options.includes(role)&&!(moduleId==='fueltrans'&&
  fueltransClientAccessAllowed(snapshot,record,false)&&isFueltransClientRole(role)))
  throw Error('Existing application role is not supported; review it within the application.');
 return role;
}

/** Coverage metadata only. Never infer a user's access from registration. */
export function nativeAccessServiceAvailable(moduleId,snapshot) {
 if(!snapshot)return false;
 if(isAuxiliaryAccessApplication(moduleId))return snapshot.auxiliaryAccessAvailable===true;
 if(moduleId==='project-leads')return snapshot.projectLeadsAccessAvailable===true;
 if(moduleId==='fueltrans')return snapshot.fueltransWorkspaceAvailable===true;
 if(moduleId==='tool-traceability')return snapshot.toolTraceabilityWorkspaceAvailable===true;
 if(moduleId==='fund-released-tracker')return snapshot.frtWorkspaceAvailable===true;
 if(moduleId==='charter-navigator')return snapshot.charterWorkspaceAvailable===true;
 if(moduleId==='material-request-hub')return snapshot.workspaceScopedMrhAvailable===true;
 return hasSeparatedNativeAccess(moduleId);
}

export function nativeAccessSelectableModuleIds(legacy,snapshot) {
 return nativeAccessModuleOptions(legacy,snapshot)
  .map(([id])=>id).filter(id=>nativeAccessServiceAvailable(id,snapshot));
}

export function nativeAccessCatalog(legacy,snapshot) {
 const modules=new Set(nativeAccessModuleOptions(legacy,snapshot).map(([id])=>id));
 return applicationsForWorkspace(snapshot?.workspaceId)
  .filter(application=>application.id!=='toolbox')
  .map(application=>{
   const moduleId=application.id==='project-leads'||isAuxiliaryAccessApplication(application.id)?
    application.id:nativeRoleModuleForApplication(application);
   const integrated=modules.has(moduleId);
   return {id:application.id,name:application.label,moduleId,integrated,
    selectable:integrated&&nativeAccessServiceAvailable(moduleId,snapshot)};
  });
}
