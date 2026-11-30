/** Central access grants preserve the stored application role. The existing
 * versioned, signed membership services remain authoritative.
 * New grants use each application's ordinary non-administrative role.
 */
export const NATIVE_ACCESS_DEFAULTS=Object.freeze({
 'time-tracker':'Employee','fueltrack-plus':'User','tradelink':'User',
 'toolbox-issues':'viewer','fund-released-tracker':'REQUESTOR','fueltrans':'viewer',
 'order-intake':'User','tool-traceability':'USER','material-request-hub':'REQUESTOR',
 'aps-aims':'Viewer','employee-eval':'employee','charter-navigator':'user'
});
const MODULE_KEYS=Object.freeze({
 timetracker:'time-tracker',fueltrack:'fueltrack-plus',tradelink:'tradelink',
 toolbox:'toolbox-issues',talkbox:'toolbox-issues',frt:'fund-released-tracker',
 fueltrans:'fueltrans',orders:'order-intake',tools:'tool-traceability',
 materials:'material-request-hub',aims:'aps-aims',evaluation:'employee-eval',
 charter:'charter-navigator'
});
export function hasSeparatedNativeAccess(moduleId){
 return Object.hasOwn(NATIVE_ACCESS_DEFAULTS,moduleId);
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
 return record?.enabled===true&&(options.includes(record.role)||record.clientManaged===true);
}
export function nativeAccessRole(moduleId,record,options){
 if(!hasSeparatedNativeAccess(moduleId))throw Error('Unknown native application.');
 const role=record&&!isIneffectiveCharterLegacy(moduleId,record)?record.role:NATIVE_ACCESS_DEFAULTS[moduleId];
 if(!options.includes(role))throw Error('Existing application role is not supported; review it within the application.');
 return role;
}
