/** Display-only signed workspace relationship, never an authorization grant. */
const RELATIONS=new Set(['owner','member','collaborator']);
export function workspaceRelationFromCatalog(catalog,{userId,workspaceId}={}){
 if(catalog?.status!=='SIGNED_MEMBER_DISCOVERY'||!userId||!workspaceId||
    !Array.isArray(catalog.rows))return null;
 const matches=catalog.rows.filter(row=>row.id===workspaceId&&
   row.active===true&&row.verifiedScope==='SIGNED_MEMBER_RPC'&&
   RELATIONS.has(row.relation));
 if(matches.length!==1)return null;
 const name=typeof matches[0].name==='string'?matches[0].name.trim().slice(0,120):'';
 return Object.freeze({userId,workspaceId,relation:matches[0].relation,name});
}
export function workspaceRelationLabel(snapshot,context){
 if(!context?.user_id||!context?.workspace_id||
   snapshot?.userId!==context.user_id||snapshot.workspaceId!==context.workspace_id||
   !RELATIONS.has(snapshot.relation))return 'Workspace relationship unverified';
 return 'Workspace '+snapshot.relation;
}

/** Display name from the same signed catalog snapshot; never determines access. */
export function workspaceDisplayName(snapshot,context){
 if(snapshot?.userId!==context?.user_id||snapshot?.workspaceId!==context?.workspace_id||
    !RELATIONS.has(snapshot?.relation)||typeof snapshot?.name!=='string')return 'Current workspace';
 return snapshot.name.trim().slice(0,120)||'Current workspace';
}
