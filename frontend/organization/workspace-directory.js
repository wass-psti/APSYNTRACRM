/** CP-WS-TEAMS-DIRECTORY-01: the workspace employee directory for every surface.
 * Manage workspace -> Teams is the source (apsyntra_workspace_people_v1): one
 * department and one job title per employee. The shell registers the verified
 * read here; renderers ask by user id. Unknown people get no label. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMPTY=Object.freeze({workspaceId:null,people:new Map(),departments:Object.freeze([])});
let registry=EMPTY;

/** @param {{workspaceId:string,people:Array<{id,department,jobTitle}>}|null} data parseWorkspacePeople() result */
export function setWorkspaceDirectory(data){
 if(!data||!UUID.test(String(data.workspaceId||''))||!Array.isArray(data.people)){registry=EMPTY;return;}
 const people=new Map();
 for(const p of data.people){
  if(!UUID.test(String(p?.id||'')))continue;
  people.set(p.id.toLowerCase(),Object.freeze({
   department:typeof p.department==='string'&&p.department?p.department:null,
   jobTitle:typeof p.jobTitle==='string'&&p.jobTitle?p.jobTitle:null
  }));
 }
 // CP-WS-DIRECTORY-SOURCE-07: the Teams department list, for apps that ask for a
 // department (the internship department is the shared OJT login, not a cost centre).
 const catalog=Array.isArray(data.catalog)&&data.catalog.length?data.catalog.filter(d=>d?.kind!=='internship').map(d=>d?.name):
  Array.isArray(data.departments)?data.departments:[];
 const departments=Object.freeze([...new Set(catalog.filter(name=>typeof name==='string'&&name.trim()).map(name=>name.trim()))]);
 registry=Object.freeze({workspaceId:data.workspaceId,people,departments});
}
/** Department names from Manage workspace -> Teams, in Teams order; [] until loaded. */
export function workspaceDepartments(){
 return registry.departments;
}
export function workspaceEmployee(userId){
 return registry.people.get(String(userId||'').toLowerCase())||null;
}
/** "Field Technician · Engineering", or "" when nothing is known. */
export function workspaceEmployeeLabel(userId){
 const p=workspaceEmployee(userId);
 return p?[p.jobTitle,p.department].filter(Boolean).join(' · '):'';
}
