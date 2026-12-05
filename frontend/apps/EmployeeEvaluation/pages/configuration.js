import {evaluationReadiness} from '../domain/readiness.js';
import {activeCatalogVersion,NEXT_CATALOG_VERSION,getVersionedCriteria} from '../domain/versioned-criteria-candidate.js';
import {readPeriodSettings} from '../domain/period-settings.js';

const STAFF_DEPARTMENTS = [
  ['ENG','Engineering'],['FIN','Finance and Accounting'],['HR','HR and Administration'],
  ['ML','Materials and Logistics'],['SALES','Sales and Marketing']
];

export function showEvaluationConfiguration(container, snapshot, onSave,{onClose=null,periodOnly=false}={}) {
  const doc = container.ownerDocument;
  const version=activeCatalogVersion(snapshot.settings),activated=version===NEXT_CATALOG_VERSION;
  container.replaceChildren();
  const add = (parent,tag,text='',className='') => {
    const node = doc.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    parent.append(node);
    return node;
  };
  add(container,'h2',periodOnly?'Evaluation Settings':'Evaluation configuration');
  const period = add(container,'section','','ee-panel');
  add(period,'h2','Evaluation period');
  if(periodOnly){const state=add(period,'p',snapshot.settings?.evaluation_window==='Open'?'Evaluations enabled':snapshot.settings?.evaluation_window==='Grace Period'?'Grace period':'Evaluations closed','ee-settings-state');state.dataset.window=snapshot.settings?.evaluation_window||'unknown';}
  if (!snapshot.settings) {
    add(period,'p','No evaluation settings record exists. The existing update contract cannot create the initial record; period editing is unavailable until the backend is initialized through an approved operation.');
  } else {
    const initial = readPeriodSettings(snapshot.settings);
    if (Number.isFinite(Date.parse(snapshot.settings.updated_at))) {
      add(period,'p','Last saved: '+new Date(snapshot.settings.updated_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' (UTC+8)');
    }
    const form = add(period,'form','','ee-editor');
    const fields = add(form,'div','','ee-editor-fields');
    function field(title, type, value) {
      const label = add(fields,'label',title);
      const input = add(label,'input');
      input.type = type;
      if (value != null) input.value = String(value);
      return input;
    }
    const name = field('Active period', 'text', initial.activePeriod);
    name.maxLength = 100; name.required = true;
    const stateLabel = add(fields,'label','Evaluation window');
    const state = add(stateLabel,'select');
    for (const value of ['Open','Grace Period','Closed']) {
      const option = add(state,'option',value);
      option.value = value;
    }
    state.value = initial.evaluationWindow;
    if(periodOnly){
      const toggleLabel=add(form,'label','','ee-period-toggle');
      const description=add(toggleLabel,'span','Allow evaluations');
      add(description,'small',' Changes apply only after saving the period.');
      const toggle=add(toggleLabel,'input');toggle.type='checkbox';toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','Allow evaluations');
      const sync=()=>{toggle.checked=state.value==='Open';toggle.indeterminate=state.value==='Grace Period';};
      toggle.addEventListener('change',()=>{state.value=toggle.checked?'Open':'Closed';sync();});
      state.addEventListener('change',sync);sync();form.insertBefore(toggleLabel,fields);
    }
    function localDate(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '';
      const local = new Date(d.getTime() - d.getTimezoneOffset()*60000);
      return local.toISOString().slice(0,16);
    }
    const opening = field('Opens (local time)', 'datetime-local', localDate(initial.windowOpenDate));
    const closing = field('Closes (local time)', 'datetime-local', localDate(initial.windowCloseDate));
    const grace = field('Grace period (days)', 'number', initial.gracePeriodDays);
    grace.min = '0'; grace.max = '3650'; grace.step = '1'; grace.required = true;
    const help=add(form,'details');add(help,'summary','Period rules');
    add(help,'p','Dates use your browser’s local time zone. Opening and closing dates do not automatically change the window state.');
    add(help,'p','New evaluations require Open. Existing eligible evaluations can be saved during Open or Grace Period. Closed prevents saves.');
    const actions = add(form,'div','','ee-editor-actions');
    const submit = add(actions,'button','Save evaluation period');
    submit.type = 'submit';
    if(onClose){const cancel=add(actions,'button','Cancel');cancel.type='button';cancel.addEventListener('click',onClose);}
    const status = add(form,'p','');
    status.setAttribute('role','status');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      submit.disabled = true;if(onClose)for(const button of actions.querySelectorAll('button'))button.disabled=true;
      status.textContent = 'Saving evaluation period…';
      try {
        const fields = {
          activePeriod:name.value, evaluationWindow:state.value,
          windowOpenDate:opening.value === localDate(initial.windowOpenDate) ?
            initial.windowOpenDate : opening.value ? new Date(opening.value).toISOString() : null,
          windowCloseDate:closing.value === localDate(initial.windowCloseDate) ?
            initial.windowCloseDate : closing.value ? new Date(closing.value).toISOString() : null,
          gracePeriodDays:grace.value
        };
        await onSave(fields);
        if (form.isConnected) status.textContent = 'Save returned; verify the refreshed period.';
      } catch (error) {
        if (form.isConnected) status.textContent = error?.message || 'Unable to save. Refresh and retry.';
      } finally {if (form.isConnected)for(const button of actions.querySelectorAll('button'))button.disabled=false;}
    });
  }

  if(periodOnly){if(!snapshot.settings&&onClose){const close=add(container,'button','Close');close.type='button';close.addEventListener('click',onClose);}return;}
  const readiness=add(container,'details','','ee-panel');readiness.dataset.eeReadiness='';
  add(readiness,'summary','Evaluation readiness');
  const state=evaluationReadiness(snapshot);
  add(readiness,'p','Period: '+state.period+' · '+state.window);
  add(readiness,'p','Source-verified Staff catalogs: '+state.ready+' · Excluded from Staff Evaluation by approved policy: '+state.excluded);
  add(readiness,'p','Missing recorded department: '+state.missing+' · Unsupported department catalog: '+state.unsupported);
  add(readiness,'p','Active supervisor role records: '+state.supervisors+' · Existing supervisor links: '+state.assigned+' · Links to active supervisor role: '+state.assignedToSupervisor);
  add(readiness,'p','These are read-only diagnostics, not new permissions or automatic changes. Use Personnel & departments and Edit employee for confirmed organizational assignments. Current Teams assignments do not replace recorded evaluation criteria.');
  for(const row of state.people.filter(row=>row.key!=='ready')){
   const detail=add(readiness,'p',row.name+' · '+(row.department||'Unassigned')+' · '+row.label);
   detail.dataset.eeReadinessStatus=row.key;
  }

  const catalogs=add(container,'details','','ee-panel');catalogs.dataset.eeCatalogDetails='';
  add(catalogs,'summary','Assessment criteria and scoring');
  const staff = add(catalogs,'section','','ee-panel');
  add(staff,'h2','Comprehensive staff criteria');
  add(staff,'p','Five department-specific factors plus five universal factors. Expand a criterion to read its recovered original description. No unsupported department fallback.');
  const staffPolicy=add(staff,'p','General Administration is excluded from Staff Evaluation by approved policy. Quick and Leadership remain available under existing evaluation eligibility.');
  staffPolicy.dataset.eeStaffPolicy='general-administration-excluded';
  const label = add(staff,'label','Departmental framework');
  const selector = add(label,'select');
  for (const [id,name] of [...STAFF_DEPARTMENTS,...(activated?[['IT','Information Technology']]:[])]) {
    const option = add(selector,'option',name);
    option.value=id;
  }
  const staffList = add(staff,'ol','','ee-criteria-list');
  function drawStaff() {
    staffList.replaceChildren();
    for (const criterion of getVersionedCriteria(version,'staff-v3',selector.value) || []) {
      const item = add(staffList,'li');
      const details = add(item,'details');
      add(details,'summary',criterion.title);
      if (criterion.description) add(details,'p',criterion.description);
    }
  }
  selector.addEventListener('change',drawStaff);
  drawStaff();

  if(activated){
    const quick=add(catalogs,'section','','ee-panel');add(quick,'h2','Quick evaluation criteria');
    const list=add(quick,'ol','','ee-criteria-list');
    for(const criterion of getVersionedCriteria(version,'quick-v3',null)){const item=add(list,'li');const details=add(item,'details');add(details,'summary',criterion.title);add(details,'p',criterion.description);}
  }
  const management = add(catalogs,'section','','ee-panel');
  add(management,'h2','GM leadership criteria');
  const leadershipList = add(management,'ol','','ee-criteria-list');
  for (const criterion of getVersionedCriteria(version,'leadership-v3',null)||[]) {const item=add(leadershipList,'li');if(criterion.description){const details=add(item,'details');add(details,'summary',criterion.title);add(details,'p',criterion.description);}else item.textContent=criterion.title;}

  const method = add(catalogs,'section','','ee-panel');
  add(method,'h2','Scoring and compatibility');
  add(method,'p','Catalog version: '+(version||'Unsupported')+'. V3.0 staff evaluations average ten ratings; leadership evaluations average fifteen.'+(activated?' Quick evaluations average seven.':'')+' Ratings are whole numbers from 1 to 5 and results round to two decimal places.');
  add(method,'p','Legacy evaluations keep their original weighted scores. V3.0 evaluations use the active versioned server-side save contract, which preserves the original criteria and personnel snapshots and calculates scores on the server.');
  add(method,'p',activated?'The approved Quick, IT Staff and Leadership descriptions are active. General Administration is explicitly excluded from Staff Evaluation; Quick and Leadership remain available under existing evaluation eligibility. OJT is outside Employee Evaluation scope. No automatic assessment creation or access grants occur here.':'The replacement Quick, IT and Leadership definitions are staged, but the matching server contract is not active. General Administration remains excluded from Staff Evaluation by approved policy. Original Staff and Leadership criteria remain in use. No automatic assessment creation or access grants occur here.');
}
