
import { CATEGORIES, PERSON_ROLES, TOOL_TYPES } from './model.js';
import {registeredRoleName} from '../../registered-role-name.js';

import { TOOL_ROLE_LABELS as roleLabels, CONFIGURABLE_TOOL_ROLES, toolPolicyDraft, validateToolPolicyDraft, toolPolicyFields } from './role-policy.js';

export function createManagement({ root, repository, signal, refresh, isBusy, getSnapshot, policyAvailable, onNotice, inlineTarget, inlineActive=()=>true }) {
  const doc = root.ownerDocument;
  const dialog = inlineTarget || root.querySelector('.ttr-management');
  const active = () => !signal.aborted && (inlineTarget ? inlineTarget.isConnected && inlineActive() : dialog.open);
  const title = dialog.querySelector('h2');
  const content = dialog.querySelector('[data-slot="management-content"]');
  const error = dialog.querySelector('[data-slot="management-error"]');
  const footer = dialog.querySelector('[data-slot="management-actions"]');
  let saving = false;
  let sequence = 0;
  let roleView = null;
  function node(tag, text = '') {
    const el = doc.createElement(tag);
    el.textContent = text;
    return el;
  }
  function button(label, handler) {
    const el = node('button', label);
    el.type = 'button';
    el.addEventListener('click', handler, { signal });
    return el;
  }
  function field(label, control) {
    const el = node('label', label);
    el.append(control);
    content.append(el);
    return control;
  }
  function textField(label, value, max) {
    const el = node('input');
    el.value = value ?? '';
    el.maxLength = max;
    el.required = true;
    return field(label, el);
  }
  function selectField(label, values, value) {
    const el = node('select');
    for (const [id, text] of values) {
      const option = node('option', text);
      option.value = id;
      el.append(option);
    }
    el.value = value ?? '';
    return field(label, el);
  }
  function start(label) {
    if (saving || isBusy() || (inlineTarget && !active())) return false;
    sequence++;
    roleView = null;
    title.textContent = label;
    error.textContent = '';
    content.replaceChildren();
    footer.replaceChildren();
    if (!inlineTarget) {
      footer.append(button('Close', () => { if (!saving) dialog.close(); }));
      if (!dialog.open) dialog.showModal();
    }
    return true;
  }
  async function commit(control, work, message) {
    if (saving || isBusy() || !active()) return;
    saving = true;
    control.disabled = true;
    error.textContent = '';
    try {
      await work();
      if (signal.aborted) return;
      if (!inlineTarget) dialog.close();
      await refresh();
      if (!signal.aborted) onNotice(message);
      if (inlineTarget && active()) { saving=false; await roles(); }
    } catch (err) {
      if (signal.aborted || (inlineTarget && !active())) return;
      error.textContent = (err.message || 'Save failed') + ' Check the latest records before retrying.';
      // A failed receipt is never automatically replayed. A terminal
      // validation or permission rejection is safe to correct in the form.
      if (!err.mayHaveCommitted && ['22023','42501','23514'].includes(err.code)) control.disabled = false;
    } finally {
      saving = false;
    }
  }
  function addSave(label, validate, work, message) {
    const control = button(label, () => {
      error.textContent = '';
      const invalid = validate();
      if (invalid) { error.textContent = invalid; return; }
      return commit(control, work, message);
    });
    control.className = 'ttr-primary';
    footer.append(control);
    return control;
  }
  function personnel(existing = null) {
    if (!start(existing ? 'Edit Personnel' : 'Add Personnel')) return;
    const name = textField('Full name', existing?.name, 160);
    const role = selectField('Roster role', PERSON_ROLES.map(r => [r,r]), existing?.role ?? 'Team Member');
    const team = textField('Team', existing?.team, 100);
    const teams = [...new Set(getSnapshot().personnel.map(p => p.team).filter(Boolean))];
    const list = node('datalist');
    list.id = 'ttr-team-options';
    for (const t of teams) { const option = node('option'); option.value = t; list.append(option); }
    team.setAttribute('list', list.id);
    content.append(list, node('p', 'Team is required by the existing roster contract. Select or enter a team.'));
    addSave(existing ? 'Save changes' : 'Add Personnel',
      () => name.value.trim().length < 2 || team.value.trim().length < 2 ? 'Enter a name and team (at least two characters each).' : '',
      () => repository.savePersonnel({ name: name.value, role: role.value, team: team.value }, existing),
      existing ? 'Personnel updated.' : 'Personnel added.');
    name.focus();
  }
  function catalog() {
    if (!start('Add to Catalog')) return;
    const name = textField('Name', '', 300);
    const type = selectField('Type', TOOL_TYPES.map(t => [t,t]), 'Tool');
    const category = selectField('Category (optional)', [['','Uncategorized'], ...CATEGORIES.map(c => [c,c])], '');
    addSave('Add to Catalog', () => name.value.trim() ? '' : 'Name is required.',
      () => repository.createCatalog({name:name.value,itemType:type.value,category:category.value}), 'Catalog item added.');
    name.focus();
  }
  async function editPolicy(role = 'USER') {
    if (!start('Role Capabilities and Section Visibility')) return;
    const current = sequence;
    const roleSelect = selectField('Application role', CONFIGURABLE_TOOL_ROLES.map(k=>[k,roleLabels[k]]), role);
    roleSelect.addEventListener('change',()=>editPolicy(roleSelect.value),{signal});
    const fields = node('div');
    content.append(fields);
    fields.append(node('p','Loading role configuration…'));
    try {
      const policy = await repository.rolePolicy(role);
      if (signal.aborted || current!==sequence || !active()) return;
      fields.replaceChildren(node('p','Section switches control display. Action switches control supported native operations within the existing role permissions.'));
      const draft = toolPolicyDraft(policy);
      for(const group of ['sections','actions']){
        fields.append(node('h3',group==='sections'?'Section visibility':'Available actions'));
        for(const {key,label:fieldLabel,checked,disabled} of toolPolicyFields(policy,group)){
          const label=node('label');label.className='ttr-policy-toggle';
          const check=node('input');check.type='checkbox';check.checked=checked;
          check.disabled=disabled;
          check.addEventListener('change',()=>{draft[group][key]=check.checked;},{signal});
          label.append(check,node('span',fieldLabel));
          fields.append(label);
        }
      }
      footer.prepend(button('Role assignments',()=>roles()));
      addSave('Save configuration',()=>validateToolPolicyDraft(draft),
        ()=>repository.saveRolePolicy(draft),'Role configuration saved.');
    }catch(err){if(!signal.aborted&&current===sequence)fields.textContent=err.message||'Role policy unavailable.';}
  }
  async function roles(search = '', offset = 0) {
    return showRoles(search, offset);
  }
  async function showRoles(search, offset, prepared = null) {
    if (!start('Tool Traceability Role Configuration')) return;
    const current = sequence;
    const query = textField('Search workspace members', search, 80);
    query.required = false;
    content.append(button('Search', () => roles(query.value, 0)));
    const results = node('div');
    content.append(results);
    results.append(node('p','Loading current assignments…'));
    try {
      const page = prepared ?? await repository.rolePage(search, offset);
      if (signal.aborted || current !== sequence || !active()) return;
      results.replaceChildren(node('p','Employee is the standard USER role. Grant or revoke application access in this application’s Application access tab. Assigning a role here never grants entry; new assignments remain disabled until access is granted.'));
      const matrix = node('section');
      matrix.append(node('h3','Existing server role boundaries (read-only)'));
      for (const key of ['ADMIN','LOGISTICS','USER']) {
        matrix.append(node('h3',roleLabels[key]),node('p',(page.capability_matrix?.[key] ?? []).map(x=>x.replaceAll('_',' ')).join(' · ')));
      }
      if (policyAvailable?.()) matrix.append(button('Configure sections and actions',()=>editPolicy()));
      else matrix.append(node('p','Configurable policy requires the verified backend activation.'));
      results.append(matrix,node('h3','Member assignments ('+page.total+')'));
      for (const member of page.items) {
        const row = node('div'); row.className = 'ttr-record';
        const memberName=registeredRoleName(member.display_name);
        row.append(node('strong',memberName),node('p',(roleLabels[member.role] ?? 'Unassigned') + ' · ' + member.status));
        const select = node('select');
        const choices = Object.entries(roleLabels).filter(([key])=>key!=='VIEWER'||member.role==='VIEWER');
        if (!member.role) choices.unshift(['','Choose role (access remains off)']);
        for (const [key,label] of choices) { const opt=node('option',label); opt.value=key; select.append(opt); }
        select.value = member.role ?? '';
        select.dataset.currentRole=select.value;
        select.setAttribute('aria-label','Role for '+memberName);
        const save = button('Save role', async () => {
          if (!['ADMIN','LOGISTICS','USER'].includes(select.value) || select.value===member.role || saving || isBusy()) return;
          if (!doc.defaultView.confirm('Change Tool Traceability role for '+memberName+' to '+roleLabels[select.value]+'?')) return;
          await commit(save,()=>repository.saveRole(member,select.value),'Tool Traceability role updated.');
        });
        select.disabled = !!member.protected_bootstrap;
        save.disabled = !!member.protected_bootstrap;
        row.append(select,save);
        results.append(row);
      }
      if (offset>0) results.append(button('Previous',()=>roles(search,Math.max(0,offset-20))));
      if (page.cursor!==null && page.cursor!==undefined) results.append(button('Next',()=>roles(search,Number(page.cursor))));
      roleView={search,offset,query,page};
    } catch (err) {
      if (!signal.aborted && current===sequence) results.textContent=err.message || 'Role assignments unavailable.';
    }
  }
  function hasRoleDraft() {
    if(!inlineTarget)return false;
    if(content.contains(doc.activeElement))return true;
    if(!roleView)return true; // A policy editor or a role fetch is in progress.
    return roleView.query.value!==roleView.search||
      [...content.querySelectorAll('select[data-current-role]')].some(select=>select.value!==select.dataset.currentRole);
  }
  async function refreshRolesIfIdle() {
    if(!inlineTarget||!active()||inlineTarget.closest('[hidden]')||saving||isBusy()||hasRoleDraft())return false;
    const view=roleView;
    try {
      const page=await repository.rolePage(view.search,view.offset);
      if(!active()||inlineTarget.closest('[hidden]')||roleView!==view||saving||isBusy()||hasRoleDraft())return false;
      if(JSON.stringify(page)!==JSON.stringify(view.page)){
        const scroll=doc.scrollingElement,top=scroll?.scrollTop;
        await showRoles(view.search,view.offset,page);
        if(scroll&&top!==undefined)scroll.scrollTop=top;
      }
      return true;
    } catch {return false;}
  }
  if (!inlineTarget) {
    dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); }, {signal});
    dialog.addEventListener('close',()=>{sequence++;},{signal});
  }
  return { personnel,catalog,roles,hasRoleDraft,refreshRolesIfIdle,dispose(){sequence++;if(!inlineTarget&&dialog.open) dialog.close();} };
}
