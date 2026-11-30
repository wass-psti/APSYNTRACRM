/** Application access is independent of application-specific role selection.
 * Enable one module at a time only after its native role editor is ready.
 * The existing versioned membership RPC remains authoritative.
 */
const SPLIT_DEFAULTS=Object.freeze({'tool-traceability':'USER'});
export function hasSeparatedNativeAccess(moduleId){
 return Object.hasOwn(SPLIT_DEFAULTS,moduleId);
}
export function nativeAccessRole(moduleId,record,options){
 if(!hasSeparatedNativeAccess(moduleId))throw Error('Native access separation is not active for this application.');
 const role=record?record.role:SPLIT_DEFAULTS[moduleId];
 if(!options.includes(role))throw Error('Existing application role is not supported; review it within the application.');
 return role;
}
