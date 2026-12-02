/** Role-aware Material Sourcing presentation.
 * Domain capabilities come from the signed MRH bootstrap. Board permissions
 * remain separate and continue to govern existing board-backed operations.
 */
const ROLES=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);
const CAPABILITIES=new Set(['view','create','edit','approve','reject','release','comment','attach','admin']);

export function projectMaterialSourcingFeatures({role,capabilities,boardView=false,boardEdit=false}={}){
 const normalized=String(role??'').trim().toUpperCase();
 const valid=ROLES.has(normalized)&&Array.isArray(capabilities)&&
  capabilities.every(value=>typeof value==='string'&&CAPABILITIES.has(value))&&
  new Set(capabilities).size===capabilities.length&&
  typeof boardView==='boolean'&&typeof boardEdit==='boolean'&&(!boardEdit||boardView);
 if(!valid)return Object.freeze({
  role:null,capabilities:Object.freeze([]),canViewMaterials:false,canOpenAddMaterial:false,
  canCreateMaterial:false,canImportMaterials:false,canBatchOperations:false,
  canArchiveRestore:false,canViewCommercial:false,canViewProcurement:false,
  canViewSupplierReferences:false,canCreateRequests:false,canEditRequests:false,
  canApproveRequests:false,canRejectRequests:false,canReleaseRequests:false,
  canComment:false,canAttach:false,canAdministerMRH:false
 });
 const grants=new Set(capabilities);
 const canViewMaterials=grants.has('view');
 const canEditBoard=canViewMaterials&&boardView&&boardEdit;
 const canCreateMaterial=canViewMaterials&&normalized==='ADMIN'&&canEditBoard;
 return Object.freeze({
  role:normalized,capabilities:Object.freeze([...capabilities]),
  canViewMaterials,canOpenAddMaterial:canViewMaterials,
  // Add Material is an ADMIN + board EDIT operation in the existing atomic RPC.
  // The MRH "create" capability refers to MRH requests, not material rows.
  canCreateMaterial,canImportMaterials:canCreateMaterial,
  canBatchOperations:canCreateMaterial,
  // Archive/restore uses the existing board EDIT contract, not MRH ADMIN.
  canArchiveRestore:canEditBoard,
  // Protected commercial and procurement reads retain their existing board VIEW checks.
  canViewCommercial:canViewMaterials&&boardView,
  canViewProcurement:canViewMaterials&&boardView,
  canViewSupplierReferences:canViewMaterials&&boardView,
  // These are the existing MRH request-workflow capabilities, not board grants.
  canCreateRequests:grants.has('create'),canEditRequests:grants.has('edit'),
  canApproveRequests:grants.has('approve'),canRejectRequests:grants.has('reject'),
  canReleaseRequests:grants.has('release'),canComment:grants.has('comment'),
  canAttach:grants.has('attach'),canAdministerMRH:grants.has('admin')
 });
}
