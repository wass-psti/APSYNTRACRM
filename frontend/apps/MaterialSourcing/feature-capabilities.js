/** Role-aware Material Sourcing presentation.
 * Domain capabilities come from the signed MRH bootstrap. Board permissions
 * remain separate and continue to govern existing board-backed operations.
 */
const ROLES=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);
const CAPABILITIES=new Set(['view','create','edit','approve','reject','release','comment','attach','admin']);

export function projectMaterialSourcingFeatures({role,capabilities,boardView=false,boardEdit=false,requestorRegisterCreate=false}={}){
 const normalized=String(role??'').trim().toUpperCase();
 const validBoardContext=typeof boardView==='boolean'&&typeof boardEdit==='boolean'&&(!boardEdit||boardView);
 const boardOnly=validBoardContext&&!normalized&&Array.isArray(capabilities)&&capabilities.length===0&&boardView===true;
 const valid=validBoardContext&&(boardOnly||(ROLES.has(normalized)&&Array.isArray(capabilities)&&
  capabilities.every(value=>typeof value==='string'&&CAPABILITIES.has(value))&&
  new Set(capabilities).size===capabilities.length));
 if(!valid)return Object.freeze({
  role:null,capabilities:Object.freeze([]),canViewMaterials:false,canOpenAddMaterial:false,
  canCreateMaterial:false,canCreateRegisterAsRequestor:false,canImportMaterials:false,canBatchOperations:false,
  canArchiveRestore:false,canViewCommercial:false,canViewProcurement:false,
  canViewSupplierReferences:false,canCreateRequests:false,canEditRequests:false,
  canApproveRequests:false,canRejectRequests:false,canReleaseRequests:false,
  canComment:false,canAttach:false,canAdministerMRH:false
 });
 const grants=new Set(capabilities);
 const canViewMaterials=grants.has('view')||boardOnly;
 const canEditBoard=canViewMaterials&&boardView&&boardEdit;
 const canCreateMaterial=canViewMaterials&&!boardOnly&&normalized==='ADMIN'&&canEditBoard;
 return Object.freeze({
  role:boardOnly?null:normalized,capabilities:Object.freeze([...capabilities]),
  canViewMaterials,canOpenAddMaterial:canViewMaterials,
  canCreateMaterial,canCreateRegisterAsRequestor:normalized==='REQUESTOR'&&requestorRegisterCreate===true&&canViewMaterials,
  canImportMaterials:canCreateMaterial,
  canBatchOperations:canEditBoard,
  canArchiveRestore:canEditBoard,
  canViewCommercial:canViewMaterials&&boardView,
  canViewProcurement:canViewMaterials&&boardView,
  canViewSupplierReferences:canViewMaterials&&boardView,
  canCreateRequests:grants.has('create'),canEditRequests:grants.has('edit'),
  canApproveRequests:grants.has('approve'),canRejectRequests:grants.has('reject'),
  canReleaseRequests:grants.has('release'),canComment:grants.has('comment'),
  canAttach:grants.has('attach'),canAdministerMRH:grants.has('admin')
 });
}