import assert from 'node:assert/strict';
import {warmNavigationCandidate} from './crm-warm-navigation-pilot.mjs';

// Exact, disposable source transformations. Raw main modules stay untouched.
// The prior MRH overlap is re-tested together with a transactional startup read,
// not promoted on the strength of its earlier isolated timings.
const patches = {
  "/frontend/app.js": [
    [
      "async function readMaterialSourcingState(isCurrent){\n const registryReady=prepareMaterialRegistryReact();\n const userId=state.context?.user_id,workspaceId=state.context?.workspace_id;\n const detail=await readMaterialSourcingEntry({api:db,auth,userId,workspaceId,isCurrent,\n  readFullBoard:()=>readVisibleBoardSnapshot(MATERIAL_SOURCING_BOARD_ID,'sourcing')});\n if(ordinaryMaterialEntry(detail)){await registryReady;return [detail,false,false,null];}\n const [edit,manage,boardUi]=await Promise.all([db.allowed(MATERIAL_SOURCING_BOARD_ID,'edit'),\n  db.allowed(MATERIAL_SOURCING_BOARD_ID,'manage'),boardStructureClient.read(MATERIAL_SOURCING_BOARD_ID)]);\n await registryReady;\n return [detail,edit,manage,boardUi];\n}\n",
      "async function readMaterialSourcingState(isCurrent){\n const registryReady=prepareMaterialRegistryReact();\n const userId=state.context?.user_id,workspaceId=state.context?.workspace_id;\n let boardUi=null,boardPermissions=null;\n const detail=await readMaterialSourcingEntry({api:db,auth,userId,workspaceId,isCurrent,\n  readFullBoard:async()=>{\n   // Both reads enforce the independently verified board visibility.\n   const [board,structure]=await Promise.all([\n    readVisibleBoardSnapshot(MATERIAL_SOURCING_BOARD_ID,'sourcing'),\n    boardStructureClient.read(MATERIAL_SOURCING_BOARD_ID)\n   ]);\n   boardUi=structure;\n   return board;\n  },\n  confirmBoardPresentation:async()=>{\n   // Keep these mutable permissions close to the render: an edit-only\n   // revocation during the full read must not resurrect write controls.\n   boardPermissions=await Promise.all([\n    db.allowed(MATERIAL_SOURCING_BOARD_ID,'edit'),\n    db.allowed(MATERIAL_SOURCING_BOARD_ID,'manage')\n   ]);\n  }});\n // The entry reader rechecks signed scope and board-view entitlement after\n // the parallel reads. The complete model is rendered just once.\n await registryReady;\n return ordinaryMaterialEntry(detail)?[detail,false,false,null]:[detail,...boardPermissions,boardUi];\n}\n"
    ],
    [
      " const incomingContext=await startupCriticalPath.measure('workspace-context',()=>db.context({\n  expectedWorkspaceId:request.target,allowInitialRecovery:!priorWorkspace,source:'startup'\n }));",
      " // Cold signed startup only: one transaction returns the same context, catalog\n // and two role classifications. Existing refresh and transition paths remain unchanged.\n const batchSkipCatalog=isFundTrackerEntryHash(location.hash);\n const batchToken=auth.accessToken,batchHash=location.hash;\n let batch=null;\n if(!priorWorkspace&&!request.target&&startupBusy){\n  try{batch=await startupCriticalPath.measure('workspace-context',()=>db.startupWorkspaceBatch(!batchSkipCatalog));}\n  catch(error){\n   // Unavailable endpoint or transient catalog/backend failure: preserve the\n   // existing full signed verification and native catalog fallback. Confirmed\n   // denials, malformed receipts and changed sessions never use this fallback.\n   if(!([0,408,429,500,502,503,504].includes(Number(error?.status))||error?.code==='PGRST202'))throw error;\n  }\n }\n const incomingContext=batch?.context??await startupCriticalPath.measure('workspace-context',()=>db.context({\n  expectedWorkspaceId:request.target,allowInitialRecovery:!priorWorkspace,source:'startup'\n }));\n if(batch&&(auth.accessToken!==batchToken||location.hash!==batchHash))\n  throw new ApiError('Signed startup scope changed; retry.',409,'WORKSPACE_REFRESH_SUPERSEDED');"
    ],
    [
      "  listBoards:()=>skipCatalog?Promise.resolve([]):startupCriticalPath.measure('board-list',()=>db.boards('active')),\n  verifyBootstrap:()=>startupCriticalPath.measure('bootstrap-role',()=>roleConfig.bootstrapVerified()),\n  verifyAdmin:()=>startupCriticalPath.measure('admin-role',()=>roleConfig.adminVerified()),",
      "  listBoards:()=>skipCatalog?Promise.resolve([]):startupCriticalPath.measure('board-list',()=>batch?batch.boards:db.boards('active')),\n  verifyBootstrap:()=>startupCriticalPath.measure('bootstrap-role',()=>batch?batch.bootstrapVerified:roleConfig.bootstrapVerified()),\n  verifyAdmin:()=>startupCriticalPath.measure('admin-role',()=>batch?batch.adminVerified:roleConfig.adminVerified()),"
    ],
    [
      "state.context?.user_id===signedId&&state.context?.workspace_id===signedWorkspace&&workspaceRefreshInFlight===request,",
      "state.context?.user_id===signedId&&state.context?.workspace_id===signedWorkspace&&workspaceRefreshInFlight===request&&(!batch||(auth.accessToken===batchToken&&location.hash===batchHash)),"
    ]
  ],
  "/frontend/data.js": [
    [
      "const BOARD_READ_RPC=new Set([",
      "const BOARD_READ_RPC=new Set([\n 'crm_startup_batch_pilot_v1',"
    ],
    [
      " async context({expectedWorkspaceId=null,allowInitialRecovery=false,retryInvalidated=true,source='context'}={}){",
      " async startupWorkspaceBatch(includeBoards){\n   const userId=this.auth?.userId,token=this.auth?.accessToken;\n   const contextGeneration=this.contextReadGeneration,boardGeneration=this.boardReadGeneration;\n   if(!validUuid(userId)||!token||this.auth?.isSignedIn!==true)\n    throw new ApiError('Signed workspace is unavailable.',403);\n   const response=await this.rpc('crm_startup_batch_pilot_v1',{p_include_boards:includeBoards});\n   if(this.auth?.isSignedIn!==true||this.auth.userId!==userId||this.auth.accessToken!==token||\n      this.contextReadGeneration!==contextGeneration||this.boardReadGeneration!==boardGeneration)\n    throw new ApiError('Signed workspace changed during startup.',409,'WORKSPACE_REFRESH_SUPERSEDED');\n   const ctx=response?.context;\n   if(ctx?.profile?.status!=='active'||!validUuid(ctx.workspace_id)||ctx.user_id!==userId)\n    throw new ApiError('Your account has no active workspace access.',403);\n   if(response.contract!=='crm-startup-batch-v1'||typeof response.bootstrapVerified!=='boolean'||\n      typeof response.adminVerified!=='boolean'||!Array.isArray(response.boards)||\n      (!includeBoards&&response.boards.length!==0))\n    throw new ApiError('Invalid signed workspace startup response.',409);\n   return structuredClone(response);\n }\n async context({expectedWorkspaceId=null,allowInitialRecovery=false,retryInvalidated=true,source='context'}={}){"
    ]
  ],
  "/frontend/apps/MaterialSourcing/native-entry.js": [
    [
      " }\n throw new ApiError('The session is refreshing. Try opening Material Sourcing again.',409);\n}\nasync function readEntrySnapshot({api,auth,userId,workspaceId,readFullBoard,isCurrent=()=>true}){\n if(!uuid.test(userId||'')||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)denied();\n const token=auth.accessToken;\n const check=()=>{\n",
      " }\n throw new ApiError('The session is refreshing. Try opening Material Sourcing again.',409);\n}\nasync function readEntrySnapshot({api,auth,userId,workspaceId,readFullBoard,confirmBoardPresentation,isCurrent=()=>true}){\n if(!uuid.test(userId||'')||workspaceId!==WORK_MANAGEMENT_WORKSPACE_ID)denied();\n const token=auth.accessToken;\n const check=()=>{\n"
    ],
    [
      " check();\n const items=[],values=[],seen=new Set();\n let cursor=null,columns=null,counts=null,role=null,board=null,roleCapabilities=null,materialRole=null,materialBoardView=false,materialRequestorRegisterCreate=false;\n while(true){\n  const page=await rpc('mrh_native_ordinary_page',{p_after_position:cursor?.position??null,p_after_id:cursor?.id??null,p_limit:200});\n  check();\n  if(page?.contract!=='mrh-native-ordinary-v1'||page.userId!==userId||page.workspaceId!==workspaceId||\n     !['ADMIN','Admin','REQUESTOR','APPROVER','WAREHOUSE','VIEWER'].includes(page.role)||\n",
      " check();\n const items=[],values=[],seen=new Set();\n let cursor=null,columns=null,counts=null,role=null,board=null,roleCapabilities=null,materialRole=null,materialBoardView=false,materialRequestorRegisterCreate=false;\n const readPage=()=>rpc('mrh_native_ordinary_page',{p_after_position:cursor?.position??null,p_after_id:cursor?.id??null,p_limit:200});\n // These two RPCs enforce their own signed access. No results are exposed\n // unless both are resolved against the same current identity and token.\n const firstPage=readPage();\n const bootstrapResult=rpc('material_request_hub_bootstrap',{p_workspace_id:workspaceId})\n  .then(data=>({data}),error=>({error}));\n while(true){\n  const page=await (cursor?readPage():firstPage);\n  check();\n  if(page?.contract!=='mrh-native-ordinary-v1'||page.userId!==userId||page.workspaceId!==workspaceId||\n     !['ADMIN','Admin','REQUESTOR','APPROVER','WAREHOUSE','VIEWER'].includes(page.role)||\n"
    ],
    [
      "     !Array.isArray(page.groups)||page.groups.length!==1||page.groups[0].id!==MATERIAL_SOURCING_GROUP.id||\n     page.groups[0].board_id!==MATERIAL_SOURCING_BOARD_ID||page.groups[0].title!==MATERIAL_SOURCING_GROUP.title)invalid();\n  if(!roleCapabilities){\n   let bootstrap=null,roleLookupUnavailable=false;\n   try{bootstrap=await rpc('material_request_hub_bootstrap',{p_workspace_id:workspaceId});}\n   catch(error){\n    check();\n    // The signed native-entry contract remains authoritative for application\n    // access. A missing separate MRH domain role must not block that route;\n    // existing board VIEW/EDIT context continues to govern board features.\n    if(error?.status===403){\n     roleCapabilities=[];materialRole=null;materialBoardView=page.boardView;roleLookupUnavailable=true;\n    }else throw error;\n   }\n   check();\n   if(!roleLookupUnavailable){\n    if(!bootstrap)invalid();\n    const bootstrapRole=String(bootstrap?.role||'').toUpperCase();\n    const allowedRoles=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);\n    const allowedCapabilities=new Set(['view','create','edit','approve','reject','release','comment','attach','admin']);\n",
      "     !Array.isArray(page.groups)||page.groups.length!==1||page.groups[0].id!==MATERIAL_SOURCING_GROUP.id||\n     page.groups[0].board_id!==MATERIAL_SOURCING_BOARD_ID||page.groups[0].title!==MATERIAL_SOURCING_GROUP.title)invalid();\n  if(!roleCapabilities){\n   const result=await bootstrapResult;\n   check();\n   if(result.error){\n    if(result.error.status!==403)throw result.error;\n    // Native-entry authority is independent of an optional MRH domain role.\n    roleCapabilities=[];\n   }else{\n    const bootstrap=result.data;\n    const bootstrapRole=String(bootstrap?.role||'').toUpperCase();\n    const allowedRoles=new Set(['ADMIN','REQUESTOR','APPROVER','WAREHOUSE','VIEWER']);\n    const allowedCapabilities=new Set(['view','create','edit','approve','reject','release','comment','attach','admin']);\n"
    ],
    [
      "    roleCapabilities=[...bootstrap.capabilities];\n    materialRole=bootstrapRole;\n    materialRequestorRegisterCreate=bootstrapRole==='REQUESTOR'&&bootstrap.registerCreate===true;\n    materialBoardView=page.boardView;\n   }\n  }else if(materialBoardView!==page.boardView)invalid();\n  if(!cursor&&page.boardView){\n   const full=await read(readFullBoard);\n",
      "    roleCapabilities=[...bootstrap.capabilities];\n    materialRole=bootstrapRole;\n    materialRequestorRegisterCreate=bootstrapRole==='REQUESTOR'&&bootstrap.registerCreate===true;\n   }\n   materialBoardView=page.boardView;\n  }else if(materialBoardView!==page.boardView)invalid();\n  if(!cursor&&page.boardView){\n   const full=await read(readFullBoard);\n"
    ],
    [
      "   if(full?.board?.id!==MATERIAL_SOURCING_BOARD_ID||full.board.workspace_id!==workspaceId)invalid();\n   // A second signed entry receipt prevents a grant revoked during full read\n   // from being treated as a current application entry.\n   const receipt=await rpc('mrh_native_ordinary_page',{p_after_position:null,p_after_id:null,p_limit:1});\n   check();\n   if(receipt?.contract!=='mrh-native-ordinary-v1'||receipt.userId!==userId||\n      receipt.workspaceId!==workspaceId||receipt.role!==page.role||receipt.boardView!==true||\n",
      "   if(full?.board?.id!==MATERIAL_SOURCING_BOARD_ID||full.board.workspace_id!==workspaceId)invalid();\n   // A second signed entry receipt prevents a grant revoked during full read\n   // from being treated as a current application entry.\n   const [receipt]=await Promise.all([\n    rpc('mrh_native_ordinary_page',{p_after_position:null,p_after_id:null,p_limit:1}),\n    confirmBoardPresentation?read(confirmBoardPresentation):null\n   ]);\n   check();\n   if(receipt?.contract!=='mrh-native-ordinary-v1'||receipt.userId!==userId||\n      receipt.workspaceId!==workspaceId||receipt.role!==page.role||receipt.boardView!==true||\n"
    ]
  ]
};

export function criticalPathCandidate(path,source){
 for(const [before,after] of patches[path]??[]){
  assert.equal(source.split(before).length,2,'Stale pilot boundary: '+path);
  source=source.replace(before,after);
 }
 return warmNavigationCandidate(path,source);
}

/** Never a production migration. Call existing signed contracts with caller
 * privileges under one STABLE statement snapshot; no access policy changes. */
export const startupBatchSql = `
create function public.crm_startup_batch_pilot_v1(p_include_boards boolean)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $function$
declare
  v_context jsonb;
  v_boards jsonb := '[]'::jsonb;
begin
  v_context := public.wm_auth_access_context();
  if auth.uid() is null or v_context->>'user_id' is distinct from auth.uid()::text
      or v_context->'profile'->>'status' is distinct from 'active'
      or v_context->>'workspace_id' is null then
    raise exception 'Signed workspace access unavailable' using errcode = '42501';
  end if;
  if p_include_boards is true then
    select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) into v_boards
      from public.wm_list_boards('active') b;
  end if;
  return jsonb_build_object('contract','crm-startup-batch-v1',
    'context',v_context,'boards',v_boards,
    'bootstrapVerified',public.apsyntra_role_is_bootstrap(),
    'adminVerified',public.apsyntra_role_is_admin());
end;
$function$;
revoke all on function public.crm_startup_batch_pilot_v1(boolean) from public, anon, authenticated;
grant execute on function public.crm_startup_batch_pilot_v1(boolean) to authenticated;
`;

export async function installStartupBatchPilot(db,dbUrl){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.ok(['127.0.0.1','localhost'].includes(new URL(dbUrl).hostname));
 await db.query(startupBatchSql);
 const proof=await db.query(`select p.prosecdef,p.provolatile,
   has_function_privilege('anon',p.oid,'execute') as anon,
   has_function_privilege('authenticated',p.oid,'execute') as signed
   from pg_proc p where p.oid='public.crm_startup_batch_pilot_v1(boolean)'::regprocedure`);
 assert.deepEqual(proof.rows,[{prosecdef:false,provolatile:'s',anon:false,signed:true}]);
 await db.query("select pg_notify('pgrst','reload schema')");
 console.log('CRM_STARTUP_BATCH_INSTALL_PASS read-only invoker; disposable runner only');
}
