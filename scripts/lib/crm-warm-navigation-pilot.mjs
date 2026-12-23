import assert from 'node:assert/strict';

/** Candidate-only changes informed by the completed 96 paired traces.
 * Never remove signed access reads, polling, database writes or permissions.
 * Keep this isolated until the unchanged cold and warm gates both pass. */
const appPatches=[
 [
  "void boot().then(()=>import('./static-cache-registration.js').then(",
  "void boot().then(()=>{\n // Worker retirement applies only to the former GitHub Pages host. Do not\n // download the otherwise no-op module on Cloudflare or other origins.\n if(location.protocol!=='https:'||location.origin!=='https://wass-psti.github.io'||!location.pathname.startsWith('/APSYNTRACRM/'))return;\n return import('./static-cache-registration.js').then("
 ],
 [
  "module=>module.registerStaticCache({enabled:false})).catch(()=>{})).catch(()=>{});",
  "module=>module.registerStaticCache({enabled:false})).catch(()=>{});\n}).catch(()=>{});"
 ],
 [
  "  // Show the destination immediately while its first complete signed data is fetched.\n  if(requiresDetail&&['log','employees'].includes(next))render();\n  if(requiresDetail)await loadTimeTracker();",
  "  // loadTimeTracker synchronously marks the destination busy and renders it\n  // before the first await. Avoid an extra full-shell render before that call.\n  if(requiresDetail)await loadTimeTracker();"
 ],
 [
  "async function refreshWorkspaceAppOrder(workspace=state.context?.workspace_id){\n if(!auth.isSignedIn||!workspace)return;",
  "async function refreshWorkspaceAppOrder(workspace=state.context?.workspace_id,isCurrent=()=>state.context?.workspace_id===workspace){\n if(!auth.isSignedIn||!workspace||!isCurrent())return;"
 ],
 [
  " if(state.context?.workspace_id!==workspace)return;\n state.appOrder=next||{workspaceId:workspace,order:[],canEdit:false};",
  " if(!isCurrent()||state.context?.workspace_id!==workspace)return;\n state.appOrder=next||{workspaceId:workspace,order:[],canEdit:false};"
 ],
 [
  "  if(force&&PROJECT_LEADS_ENABLED){\n   await refreshProjectLeadsNavigation({actor,workspace,token,generation});\n   if(generation!==crmRoleReadGeneration||!auth.isSignedIn||auth.userId!==actor||auth.accessToken!==token||state.context?.workspace_id!==workspace)return;\n  }\n  await refreshWorkspaceAppOrder(workspace);\n  void refreshMemberAvatars(workspace);",
  "  const isCurrent=()=>generation===crmRoleReadGeneration&&auth.isSignedIn&&auth.userId===actor&&auth.accessToken===token&&state.context?.user_id===actor&&state.context?.workspace_id===workspace;\n  // Independent signed presentation metadata: preserve both requests and wait\n  // for them before publishing the refreshed shell. No cached grants.\n  await Promise.all([\n   force&&PROJECT_LEADS_ENABLED?refreshProjectLeadsNavigation({actor,workspace,token,generation}):Promise.resolve(),\n   refreshWorkspaceAppOrder(workspace,isCurrent)\n  ]);\n  if(!isCurrent())return;\n  void refreshMemberAvatars(workspace);"
 ]
];

export function warmNavigationCandidate(path,source){
 if(path!=='/frontend/app.js')return source;
 for(const [before,after] of appPatches){
  assert.equal(source.split(before).length,2,'Stale warm-navigation boundary: '+before.slice(0,80));
  source=source.replace(before,after);
 }
 return source;
}
