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
  typeof boardView==='boolean'&&typeof boardEdit==='boolean';
 if(!valid)return Object.freeze({
  role:null,capabilities:Object.freeze([]),canViewMaterials:false,canOpenAddMaterial:false,
  canCreateMaterial:false,canImportMaterials:false,canBatchOperations:false,
  canArchiveRestore:false,canViewCommercial:false,canViewProcurement:false,
  canViewSupplierReferences:false
 });
 const grants=new Set(capabilities);
 const canViewMaterials=grants.has('view');
 const canCreateMaterial=normalized==='ADMIN'&&boardEdit;
 return Object.freeze({
  role:normalized,capabilities:Object.freeze([...capabilities]),
  canViewMaterials,canOpenAddMaterial:canViewMaterials,
  // Add Material is an ADMIN + board EDIT operation in the existing atomic RPC.
  // The MRH "create" capability refers to MRH requests, not material rows.
  canCreateMaterial,canImportMaterials:canCreateMaterial,
  canBatchOperations:canCreateMaterial,
  // Archive/restore uses the existing board EDIT contract, not MRH ADMIN.
  canArchiveRestore:boardEdit,
  // Protected commercial and procurement reads retain their existing board VIEW checks.
  canViewCommercial:canViewMaterials&&boardView,
  canViewProcurement:canViewMaterials&&boardView,
  canViewSupplierReferences:canViewMaterials&&boardView
 });
}
