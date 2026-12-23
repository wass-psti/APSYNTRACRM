// Shared role labels and policy form contract. The signed server remains authoritative.
export const TOOL_ROLE_LABELS = Object.freeze({ ADMIN:'Admin', LOGISTICS:'Logistics', USER:'Employee', VIEWER:'Viewer (legacy)' });
export const CONFIGURABLE_TOOL_ROLES = Object.freeze(['ADMIN','LOGISTICS','USER']);
export const TOOL_POLICY_LABELS = Object.freeze({
 dashboard:'Dashboard totals',personnel:'Personnel',catalog:'Catalog',new_request:'New Request',
 my_requests:'My Requests',traceability_log:'Traceability Log',inspection_queue:'Inspection Queue',
 request_details:'Request detail view',create_request:'Submit requests',add_personnel:'Add personnel',
 edit_personnel:'Edit personnel',add_catalog:'Add catalog items',approve:'Approve requests',
 reject:'Reject eligible requests',return:'Record returns',resubmit:'Resubmit eligible requests',
 inspection_release:'Release inspected equipment'
});
export function toolPolicyDraft(policy){
 return {role:policy.role,version:policy.version,sections:{...policy.sections},actions:{...policy.actions}};
}
export function validateToolPolicyDraft(draft){
 return draft.sections.new_request && draft.actions.create_request && (!draft.sections.catalog || !draft.sections.personnel)
  ? 'Keep catalog and personnel visible when request creation is enabled.' : '';
}
export function toolPolicyFields(policy,group){
 return Object.keys(policy[group]).map(key=>({key,label:TOOL_POLICY_LABELS[key]??key,
  checked:policy[group][key]===true,disabled:group==='actions'&&policy.actionLimits[key]!==true}));
}
export function toolPolicyMatches(a,b){
 return !!a && !!b && a.role===b.role && a.version===b.version && ['sections','actions'].every(group=>
  a[group] && b[group] && Object.keys(a[group]).length===Object.keys(b[group]).length &&
  Object.keys(a[group]).every(key=>a[group][key]===b[group][key]));
}

export function toolPolicyDraftFromForm(policy,form){
 const draft=toolPolicyDraft(policy);
 for(const group of ['sections','actions'])for(const field of toolPolicyFields(policy,group)){
  if(!field.disabled)draft[group][field.key]=form.has(group+':'+field.key);
 }
 return draft;
}
