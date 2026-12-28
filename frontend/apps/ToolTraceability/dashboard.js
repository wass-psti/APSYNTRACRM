import {sameProjection,quietSnapshotFits,quietDenied} from './quiet-refresh.js?v=cp-global-refresh-02g';
import { createManagement } from './management.js?v=cp-crm-role-ui-01a4-theme-01-cp-role-inline-center-02';
import { CATEGORIES, dashboardMetrics, displayStatus, filterCatalog, newDraft, requestFields, selectPerson, selectTool, validateDraft } from './model.js';

function element(doc, tag, text = '', className = '') {
  const node = doc.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

/**
 * Keep the existing native management dialog outside application panels that
 * can be hidden when the user switches workspace tabs. The dialog keeps its
 * existing controller and event listeners; only its DOM host changes.
 */
export function createToolTraceabilityDialogHost(root, dialog) {
  const doc = root.ownerDocument;
  if (!doc.body || !dialog) throw Error('Tool Traceability dialog host unavailable.');

  const host = doc.createElement('div');
  host.className = 'ttr-dialog-host';

  function syncTheme() {
    const theme = doc.documentElement.getAttribute('data-aps-monday-theme');
    if (theme) host.setAttribute('data-theme', theme);
    else host.removeAttribute('data-theme');
  }

  syncTheme();
  doc.body.append(host);
  host.append(dialog);

  const Observer = doc.defaultView?.MutationObserver;
  const observer = Observer ? new Observer(syncTheme) : null;
  observer?.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ['data-aps-monday-theme']
  });

  return {
    dispose() {
      observer?.disconnect();
      host.remove();
    }
  };
}

export function mountToolTraceability(container, repository, { today } = {}) {
  const doc = container.ownerDocument;
  const root = element(doc, 'section', '', 'tool-traceability');
  const abort = new AbortController();
  const options = { signal: abort.signal };
  let snapshot = { tools: [], personnel: [], requests: [] };
  let draft = newDraft(today);
  let loaded = false;
  let busy = false;
  let reviewed = null;
  let submitting = false;
  let limit = 50;
  let requestFilter = 'All';
  let personalOnly = false;
  let detailSequence = 0;
  let detailBusy = false;
  let canInspect = false;
  let capabilities = [];
  let roleConfigurationAvailable = false;
  let rolePolicy = null;
  let quietBusy = false;
  let quietGeneration = 0;
  let quietOversized = false;
  let dragging = false;
  let emptyDraft = newDraft(draft.start);
  const visible = key => rolePolicy?.sections?.[key] !== false;
  const allowed = key => rolePolicy?.actions?.[key] !== false;
  root.innerHTML = `
    <header class="ttr-header"><div><h1>Tools &amp; Equipment Traceability</h1><p>Drag items from the catalog to build borrow requests</p></div>
      <div class="ttr-actions"><button type="button" data-ttr-action="my">My Requests</button><button type="button" data-ttr-action="refresh">Refresh</button></div></header>
    <p class="ttr-mode" data-slot="mode"></p>
    <div class="ttr-metrics" data-section="dashboard" data-slot="metrics"></div>
    <div class="ttr-layout">
      <aside class="ttr-sidebar">
        <section class="ttr-panel" data-section="personnel"><h2 class="ttr-panel-heading">Personnel <button type="button" data-ttr-action="add-personnel" hidden>+ Add Personnel</button></h2><div class="ttr-body" data-slot="people"></div></section>
        <section class="ttr-panel" data-section="catalog"><h2 class="ttr-panel-heading">Catalog <button type="button" data-ttr-action="add-catalog" hidden>+ Add Catalog</button></h2><div class="ttr-body">
          <label>Search catalog<input type="search" data-input="search" placeholder="Search catalog..."></label>
          <label>Category<select data-input="category"><option value="">All categories</option></select></label>
          <div data-slot="catalog"></div><button type="button" data-ttr-action="more" hidden>Load more</button>
        </div></section>
      </aside>
      <div class="ttr-main">
        <section class="ttr-panel" data-section="new_request"><h2>New Request</h2><form class="ttr-body" data-form="request">
          <label>Tools &amp; Equipment</label><div class="ttr-drop" data-drop="tools" data-slot="selected-tools"></div>
          <div class="ttr-fields"><div><label>Leader</label><div class="ttr-drop" data-drop="leader" data-slot="selected-leader"></div></div>
          <div><label>Members</label><div class="ttr-drop" data-drop="members" data-slot="selected-members"></div></div></div>
          <div class="ttr-fields"><label>Start date<input type="date" data-input="start" required></label><label>Return date<input type="date" data-input="end" required></label></div>
          <label>Purpose (optional)<textarea data-input="purpose" rows="3" placeholder="Brief description of why these tools are needed..."></textarea></label>
          <button class="ttr-primary" type="submit" data-ttr-action="review" disabled>Review Request</button>
          <p role="status" data-slot="validation"></p>
        </form></section>
        <section class="ttr-panel" data-section="inspection_queue"><h2>Inspection Queue <span data-slot="inspection-count"></span></h2><div class="ttr-body ttr-inspections"><p>Returned — awaiting inspection</p><div data-slot="inspection-actions"></div><div data-slot="inspections"></div></div></section>
      </div>
    </div>
    <section class="ttr-panel ttr-ledger"><h2 data-slot="ledger-title">Traceability Log</h2><div class="ttr-body"><div class="ttr-actions ttr-filters" data-slot="filters"></div><div data-slot="requests"></div></div></section>
    <dialog class="ttr-dialog"><h2>Review Request</h2><div data-slot="summary"></div><p role="alert" data-slot="submit-error"></p><div class="ttr-actions"><button type="button" data-ttr-action="cancel">Cancel</button><button class="ttr-primary" type="button" data-ttr-action="submit">Submit preview request</button></div></dialog>
    <dialog class="ttr-dialog ttr-detail" aria-labelledby="ttr-detail-title"><h2 id="ttr-detail-title">Request Details</h2><div data-slot="detail-content"></div><p role="alert" data-slot="detail-error"></p><div class="ttr-actions" data-slot="detail-actions"></div><div class="ttr-actions"><button type="button" data-ttr-action="close-detail">Close</button></div></dialog>
    <dialog class="ttr-dialog ttr-management" aria-labelledby="ttr-management-title"><h2 id="ttr-management-title">Management</h2><div data-slot="management-content"></div><p role="alert" data-slot="management-error"></p><div class="ttr-actions" data-slot="management-actions"></div></dialog>
    <p role="status" data-slot="notice"></p>`;
  container.replaceChildren(root);
  const slot = name => root.querySelector('[data-slot="' + name + '"]');
  const input = name => root.querySelector('[data-input="' + name + '"]');
  const action = name => root.querySelector('[data-ttr-action="' + name + '"]');
  const dialog = root.querySelector('dialog');
  const details = root.querySelector('.ttr-detail');
  const management = createManagement({ root, repository, signal: abort.signal, refresh, isBusy:()=>busy, getSnapshot:()=>snapshot, policyAvailable:()=>!!rolePolicy, onNotice:message=>{slot('notice').textContent=message;} });
  const managementDialog = root.querySelector('.ttr-management');
  const managementDialogHost = createToolTraceabilityDialogHost(root, managementDialog);
  root.addEventListener('dragstart',()=>{dragging=true;quietGeneration++;},options);
  root.addEventListener('dragend',()=>{dragging=false;},options);
  action('add-personnel').addEventListener('click',()=>management.personnel(),options);
  action('add-catalog').addEventListener('click',()=>management.catalog(),options);
  root.addEventListener('ttr-role-configuration-open',()=>{
    if (capabilities.includes('admin')) management.roles();
  }, options);
  // The CRM Role Configuration tab hosts the same domain editor directly.
  root.addEventListener('ttr-role-configuration-inline',event=>{
    const {target,isCurrent,registerDispose,registerRefresh}=event.detail??{};
    if(!capabilities.includes('admin')||!target?.isConnected||typeof isCurrent!=='function'||!isCurrent())return;
    const controller=new AbortController();
    const stop=()=>controller.abort();
    abort.signal.addEventListener('abort',stop,{once:true});
    target.innerHTML='<section class="tool-traceability rc-domain-role-workspace"><h2>Tool Traceability roles</h2><div data-slot="management-content"></div><p role="alert" data-slot="management-error"></p><div class="ttr-actions" data-slot="management-actions"></div><p role="status" data-slot="inline-notice"></p></section>';
    const inlineTarget=target.firstElementChild;
    const inlineManagement=createManagement({root,repository,signal:controller.signal,refresh,isBusy:()=>busy,getSnapshot:()=>snapshot,
      policyAvailable:()=>!!rolePolicy,onNotice:message=>{inlineTarget.querySelector('[data-slot="inline-notice"]').textContent=message;},
      inlineTarget,inlineActive:()=>isCurrent()&&capabilities.includes('admin')});
    registerDispose?.(()=>{inlineManagement.dispose();controller.abort();abort.signal.removeEventListener('abort',stop);});
    registerRefresh?.({refreshIfIdle:inlineManagement.refreshRolesIfIdle,hasDraft:inlineManagement.hasRoleDraft});
    void inlineManagement.roles();
  },options);
  for (const category of CATEGORIES) {
    const option = element(doc, 'option', category);
    option.value = category;
    input('category').append(option);
  }
  const preview = repository.mode === 'fixture';
  const canSubmit = typeof repository.submit === 'function';
  slot('mode').textContent = preview ? 'Preview — isolated sample data. No production changes.' :
    canSubmit ? 'Native records — signed borrowing requests.' : 'Native records — review only.';
  action('submit').hidden = !canSubmit;
  action('submit').textContent = preview ? 'Submit preview request' : 'Submit Request';

  function button(text, event, className = '') {
    const node = element(doc, 'button', text, className);
    node.type = 'button';
    node.addEventListener('click', event, options);
    return node;
  }
  function chip(item, kind, choose, disabled = false) {
    const node = button(item.name, choose, 'ttr-chip');
    node.disabled = disabled;
    node.title = item.name + ' · ' + item.id;
    node.draggable = !disabled;
    node.dataset.itemId = item.id;
    node.dataset.itemKind = kind;
    node.addEventListener('dragstart', event => {
      event.dataTransfer.setData('text/plain', JSON.stringify({ kind, id: item.id }));
      event.dataTransfer.effectAllowed = 'copy';
    }, options);
    return node;
  }
  function chooseTool(tool) {
    if (selectTool(draft, tool)) renderDraft();
  }
  function choosePerson(person) {
    if (selectPerson(draft, person)) renderDraft();
  }
  function renderPeople() {
    const panel = slot('people');
    panel.replaceChildren();
    for (const role of ['Team Leader', 'Team Member']) {
      const people = snapshot.personnel.filter(person => person.active && person.role === role);
      panel.append(element(doc, 'h3', role + 's (' + people.length + ')'));
      const group = element(doc, 'div', '', 'ttr-chips');
      for (const person of people) {
        const item = chip(person, role, () => choosePerson(person));
        if (capabilities.includes('manage_personnel') && allowed('edit_personnel')) {
          const wrap = element(doc,'div','','ttr-person-chip');
          const edit = button('Edit',()=>management.personnel(person));
          edit.setAttribute('aria-label','Edit personnel '+person.name);
          wrap.append(item,edit);
          group.append(wrap);
        } else group.append(item);
      }
      panel.append(group);
    }
  }
  function renderCatalog() {
    const panel = slot('catalog');
    panel.replaceChildren();
    const filtered = filterCatalog(snapshot.tools, input('search').value, input('category').value);
    const visible = filtered.slice(0, limit);
    for (const type of ['Tool', 'Equipment']) {
      panel.append(element(doc, 'h3', type + (type === 'Tool' ? 's' : '') + ' (' + filtered.filter(tool => tool.itemType === type).length + ')'));
      const group = element(doc, 'div', '', 'ttr-chips');
      for (const tool of visible.filter(item => item.itemType === type)) {
        const node = chip(tool, 'tool', () => chooseTool(tool), tool.availability !== 'Available' || tool.stockQuantity < 1 || (tool.borrowedQuantity ?? 0) > 0);
        node.dataset.availability = tool.availability;
        group.append(node);
      }
      panel.append(group);
    }
    if (!filtered.length) panel.append(element(doc, 'p', 'No matching catalog items.'));
    action('more').hidden = visible.length >= filtered.length;
  }
  function selected(name, ids, items, empty, remove) {
    const target = slot(name);
    target.replaceChildren();
    if (!ids.length) target.append(element(doc, 'span', empty));
    for (const id of ids) {
      const item = items.find(row => row.id === id);
      const node = button((item?.name ?? 'Unavailable selection') + ' ×', () => { remove(id); renderDraft(); }, 'ttr-chip');
      node.setAttribute('aria-label', 'Remove ' + (item?.name ?? id));
      target.append(node);
    }
  }
  function renderDraft() {
    selected('selected-tools', draft.toolIds, snapshot.tools, 'Drag or click catalog items', id => { draft.toolIds = draft.toolIds.filter(value => value !== id); });
    selected('selected-leader', draft.leaderId ? [draft.leaderId] : [], snapshot.personnel, 'Drag or click a leader', () => { draft.leaderId = ''; });
    selected('selected-members', draft.memberIds, snapshot.personnel, 'Drag or click members', id => { draft.memberIds = draft.memberIds.filter(value => value !== id); });
    input('start').value = draft.start;
    input('end').value = draft.end;
    input('purpose').value = draft.purpose;
    updateValidation();
  }
  function updateValidation() {
    const errors = validateDraft(draft, snapshot);
    const pending = repository.pendingSubmission?.();
    action('review').disabled = !loaded || busy || !allowed('create_request') || !!pending || errors.length > 0;
    slot('validation').textContent = !allowed('create_request') ? 'Request creation is disabled for this role.' : pending ? 'Earlier submission unconfirmed. Refresh to check My Requests.' : errors[0] ?? '';
  }
  function renderMetrics() {
    const metrics = dashboardMetrics(snapshot);
    slot('metrics').replaceChildren();
    for (const [key, label] of [['total','Total tools'],['available','Available'],['inUse','In use'],['active','Active requests'],['returned','Returned']]) {
      const card = element(doc, 'div', '', 'ttr-metric');
      card.dataset.metric = key;
      card.append(element(doc, 'span', label), element(doc, 'strong', loaded ? String(metrics[key]) : '—'));
      slot('metrics').append(card);
    }
  }
  function renderInspection() {
    const returned = snapshot.tools.filter(tool => tool.availability === 'Returned');
    slot('inspection-count').textContent = String(returned.length);
    slot('inspections').replaceChildren();
    slot('inspection-actions').replaceChildren();
    if (canInspect && returned.length) {
      const release = button('Release inspected items (' + returned.length + ')', () => releaseInspections(returned));
      release.disabled = busy;
      slot('inspection-actions').append(release);
    }
    for (const tool of returned) {
      const row = element(doc, 'div', '', 'ttr-record');
      row.append(element(doc, 'strong', tool.name), element(doc, 'p', tool.itemType + ' · ' + (tool.category ?? 'Uncategorized')));
      row.append(element(doc, 'span', 'Inspection pending', 'ttr-pending'));
      if (canInspect) {
        const release = button('Release after inspection', () => releaseInspections([tool]));
        release.disabled = busy;
        row.append(release);
      }
      slot('inspections').append(row);
    }
    if (!returned.length) slot('inspections').append(element(doc, 'p', 'No items awaiting inspection.'));
  }
  async function releaseInspections(tools) {
    if (busy || !canInspect || !tools.length) return;
    if (!doc.defaultView.confirm('Confirm all ' + tools.length + ' selected tools have been physically inspected and are fit for use. Release to Available?')) return;
    busy = true;
    renderInspection();
    updateValidation();
    let completed = 0;
    let message;
    try {
      for (const tool of tools) {
        if (abort.signal.aborted) return;
        await repository.releaseInspection(tool);
        completed++;
      }
      message = completed + ' inspected tools released.';
    } catch (error) {
      message = completed + ' releases confirmed. Stopped: ' + (error.message || 'Outcome unconfirmed') + '. Refresh before retrying.';
    } finally {
      busy = false;
      if (!abort.signal.aborted) {
        await refresh();
        slot('notice').textContent = message || 'Refresh to verify release outcomes.';
      }
    }
  }
  function detailValue(value) {
    if (value === null || value === undefined || value === '') return 'Not recorded';
    if (Array.isArray(value)) return value.length ? value.map(detailValue).join(' · ') : 'None';
    if (typeof value === 'object') return Object.entries(value).map(([key, item]) => key + ': ' + detailValue(item)).join('; ');
    return String(value);
  }
  function detailRow(target, label, value) {
    const row = element(doc, 'div', '', 'ttr-detail-row');
    row.append(element(doc, 'dt', label), element(doc, 'dd', detailValue(value)));
    target.append(row);
  }
  function personNames(people) {
    return (people ?? []).map(person => person.name ?? person.id);
  }
  function renderDetails(result) {
    const { request, attachments = [], capabilities = [], own = false, rolePolicy: freshPolicy = null } = result;
    const permits = key => freshPolicy?.actions?.[key] !== false;
    const target = slot('detail-content');
    const list = element(doc, 'dl', '', 'ttr-detail-grid');
    detailRow(list, 'Reference', request.reference);
    detailRow(list, 'Request name', request.name);
    detailRow(list, 'Status', displayStatus(request, today));
    detailRow(list, 'Extension state', request.extensionState);
    detailRow(list, 'Submitted by', personNames(request.loggedBy));
    detailRow(list, 'Team leader', personNames(request.teamLeader));
    detailRow(list, 'Team members', personNames(request.teamMembers));
    detailRow(list, 'Start date', request.borrowWindow?.from);
    detailRow(list, 'Return due', request.borrowWindow?.to);
    detailRow(list, 'Actual return', request.actualReturn);
    detailRow(list, 'Purpose', request.purpose);
    detailRow(list, 'Tools and equipment', (request.tools?.linkedItems ?? []).map(tool => tool.name ?? tool.id));
    detailRow(list, 'Created', request.createdAt);
    detailRow(list, 'Updated', request.updatedAt);
    const shown = new Set(['reference','name','requestStatus','extensionState','loggedBy','teamLeader','teamMembers','borrowWindow','actualReturn','purpose','tools','createdAt','updatedAt','id','version','updates','clientSubmissionId','isMine']);
    for (const [key, value] of Object.entries(request)) {
      if (!shown.has(key)) detailRow(list, key.replace(/([a-z])([A-Z])/g, '$1 $2'), value);
    }
    target.replaceChildren(list, element(doc, 'h3', 'Updates'));
    const updates = request.updates ?? [];
    if (!updates.length) target.append(element(doc, 'p', 'No recorded updates.'));
    for (const update of updates) {
      const row = element(doc, 'div', '', 'ttr-record');
      row.append(element(doc, 'strong', (update.creator?.name ?? 'Unknown author') + ' · ' + (update.created_at ?? '')),
        element(doc, 'p', update.text_body ?? ''));
      target.append(row);
    }
    target.append(element(doc, 'h3', 'Attachments'));
    if (!attachments.length) target.append(element(doc, 'p', 'No recorded attachments.'));
    for (const attachment of attachments) target.append(element(doc, 'p', attachment.name + ' · ' + (attachment.mime_type ?? '') + ' · ' + (attachment.size_bytes ?? 0) + ' bytes'));
    const actions = slot('detail-actions');
    actions.replaceChildren();
    if (typeof repository.transition !== 'function') return;
    const can = capability => capabilities.includes(capability);
    const add = (label, operation) => actions.append(button(label, () => changeRequest(request, operation, label)));
    if (request.requestStatus === 'Pending Approval') {
      if (can('approve') && permits('approve')) add('Approve', 'approve');
      if (permits('reject') && (can('reject') || (own && can('edit_own')))) add('Reject request', 'reject');
    }
    if (request.requestStatus === 'Borrowed' && can('return') && permits('return')) add('Record full return', 'return');
    if (request.requestStatus === 'Rejected' && permits('resubmit') && (can('edit_request') || (own && can('edit_own')))) add('Resubmit', 'resubmit');
  }
  async function openDetails(request) {
    if (!visible('request_details')) return;
    const seq = ++detailSequence;
    slot('detail-error').textContent = '';
    slot('detail-actions').replaceChildren();
    slot('detail-content').textContent = 'Loading request details…';
    if (!details.open) details.showModal();
    try {
      const result = repository.detail ? await repository.detail(request.id) : { request };
      if (abort.signal.aborted || seq !== detailSequence || !details.open) return;
      renderDetails(result);
    } catch (error) {
      if (abort.signal.aborted || seq !== detailSequence || !details.open) return;
      slot('detail-content').textContent = '';
      slot('detail-error').textContent = error.message || 'Unable to load request details.';
    }
  }
  async function changeRequest(request, operation, label) {
    if (busy || detailBusy) return;
    const warning = operation === 'return' ? 'Confirm every borrowed item has physically been returned. Record full return for ' : label + ' for ';
    if (!doc.defaultView.confirm(warning + request.reference + '?')) return;
    const reason = operation === 'reject' ? doc.defaultView.prompt('Rejection reason (optional)', '') : '';
    if (reason === null) return;
    detailBusy = true;
    busy = true;
    for (const control of slot('detail-actions').querySelectorAll('button')) control.disabled = true;
    slot('detail-error').textContent = '';
    try {
      await repository.transition(request, operation, reason);
      if (abort.signal.aborted) return;
      busy = false;
      await refresh();
      if (!abort.signal.aborted) await openDetails(request);
    } catch (error) {
      if (abort.signal.aborted) return;
      slot('detail-error').textContent = (error.message || 'Action could not be confirmed') + ' Refresh the records before attempting another action.';
    } finally {
      detailBusy = false;
      busy = false;
      if (!abort.signal.aborted) updateValidation();
    }
  }
  action('close-detail').addEventListener('click', () => { if (!detailBusy) details.close(); }, options);
  details.addEventListener('cancel', event => { if (detailBusy) event.preventDefault(); }, options);
  details.addEventListener('close', () => { detailSequence++; }, options);
  function renderLedger({preserveControls=false}={}) {
    if (!visible('traceability_log')) personalOnly = true;
    else if (!visible('my_requests')) personalOnly = false;
    root.querySelector('.ttr-ledger').hidden = !visible('traceability_log') && !visible('my_requests');
    action('my').hidden = !visible('traceability_log') || !visible('my_requests');
    slot('ledger-title').textContent = personalOnly ? 'My Requests' : 'Traceability Log';
    action('my').textContent = personalOnly ? 'All Requests' : 'My Requests';
    if(!preserveControls)slot('filters').replaceChildren();
    if(!preserveControls)for (const status of ['All','Pending Approval','Borrowed','Overdue','Extension Requested','Returned','Rejected']) {
      const node = button(status, () => { requestFilter = status; renderLedger(); });
      node.setAttribute('aria-pressed', String(status === requestFilter));
      slot('filters').append(node);
    }
    const target = slot('requests');
    target.replaceChildren();
    const source = personalOnly ? (snapshot.myRequests ?? snapshot.requests.filter(request => repository.mode === 'fixture' && request.isMine === true)) : snapshot.requests;
    const rows = source.filter(request =>
      (requestFilter === 'All' || request.requestStatus === requestFilter || request.extensionState === requestFilter || displayStatus(request, today) === requestFilter));
    for (const request of rows) {
      const status = displayStatus(request, today);
      const record = element(doc, 'article', '', 'ttr-record');
      record.dataset.status = status;
      record.append(element(doc, 'strong', request.reference + ' · ' + status));
      record.append(element(doc, 'p', (request.tools?.linkedItems ?? []).map(tool => tool.name ?? tool.id).join(' · ')));
      record.append(element(doc, 'p', (request.teamLeader?.[0]?.name ?? request.name ?? '') + ' · ' + (request.teamMembers?.length ?? 0) + ' members'));
      record.append(element(doc, 'p', (request.borrowWindow?.from ?? '—') + ' → ' + (request.borrowWindow?.to ?? '—')));
      const controls = element(doc, 'div', '', 'ttr-actions ttr-record-actions');
      const view = button('View Details', () => openDetails(request));
      view.setAttribute('aria-label', 'View details for ' + request.reference);
      if (visible('request_details')) controls.append(view);
      record.append(controls);
      target.append(record);
    }
    if (!rows.length) target.append(element(doc, 'p', 'No matching requests.'));
  }
  function render({preserveControls=false}={}) {
    for (const section of root.querySelectorAll('[data-section]')) section.hidden = !visible(section.dataset.section);
    action('add-personnel').hidden = !capabilities.includes('manage_personnel') || !allowed('add_personnel');
    action('add-catalog').hidden = !capabilities.includes('manage_tools') || !allowed('add_catalog');
    renderMetrics(); renderPeople(); renderCatalog(); renderDraft(); renderInspection(); renderLedger({preserveControls});
    const available = capabilities.includes('admin');
    root.dataset.roleConfigurationAvailable = String(available);
    if (available !== roleConfigurationAvailable) {
      roleConfigurationAvailable = available;
      root.dispatchEvent(new CustomEvent('ttr-role-configuration-availability', {
        bubbles: true,
        detail: { available },
      }));
    }
  }
  async function refresh() {
    if (busy) return;
    quietGeneration++;
    quietOversized=false;
    busy = true;
    action('refresh').disabled = true;
    updateValidation();
    slot('notice').textContent = 'Loading records…';
    try {
      const next = await repository.load();
      if (abort.signal.aborted) return;
      snapshot = next;
      canInspect = false;
      capabilities = [];
      if (repository.access) {
        try { const access = await repository.access(); capabilities = access.capabilities; rolePolicy = access.rolePolicy ?? null; canInspect = capabilities.includes('manage_tools') && allowed('inspection_release'); } catch { /* existing record views remain available */ }
      } else if (repository.inspectionAccess) {
        try { canInspect = await repository.inspectionAccess(); } catch { /* existing record views remain available */ }
      }
      if (abort.signal.aborted) return;
      loaded = true;
      render();
      if (next.recoveredRequest) {
        draft = newDraft(today);
        emptyDraft = newDraft(draft.start);
        personalOnly = true;
        requestFilter = 'All';
        render();
        slot('notice').textContent = 'Recovered saved request ' + next.recoveredRequest.reference + '.';
      } else {
        slot('notice').textContent = next.pendingSubmission ?
          'Earlier submission remains unconfirmed. Check My Requests or contact Logistics before retrying.' : '';
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      slot('notice').textContent = error.message || 'Could not load Tool Traceability.';
      loaded = false;
      capabilities = [];
      rolePolicy = null;
      canInspect = false;
      snapshot = { tools: [], personnel: [], requests: [], myRequests: [] };
      render();
    } finally {
      if (!abort.signal.aborted) {
        busy = false;
        action('refresh').disabled = false;
        updateValidation();
      }
    }
  }
  function quietEligible(){
    const active=root.getRootNode()?.activeElement??doc.activeElement;
    return repository.mode==='signed'&&typeof repository.readQuiet==='function'&&loaded&&!!rolePolicy&&
      !busy&&!detailBusy&&!submitting&&!dragging&&!quietOversized&&quietSnapshotFits(snapshot)&&!abort.signal.aborted&&
      root.isConnected&&root.getClientRects().length>0&&!root.closest('[hidden]')&&doc.visibilityState!=='hidden'&&doc.defaultView?.navigator?.onLine!==false&&
      !details.open&&!dialog.open&&!managementDialog.open&&!repository.pendingSubmission?.()&&sameProjection(draft,emptyDraft)&&
      !(root.contains(active)&&active?.closest?.("input,textarea,select,[contenteditable='true'],[data-slot='catalog'],[data-slot='people'],[data-slot='inspections'],[data-slot='inspection-actions'],[data-slot='requests']"));
  }
  function invalidateQuiet(message){
    quietGeneration++;
    loaded=false;capabilities=[];rolePolicy=null;canInspect=false;
    snapshot={tools:[],requests:[],myRequests:[],personnel:[]};
    render();
    slot('notice').textContent=message;
  }
  async function refreshQuiet(canApply=()=>true){
    if(quietBusy||!canApply()||!quietEligible())return false;
    quietBusy=true;
    const previous=snapshot,generation=quietGeneration;
    const valid=()=>canApply()&&snapshot===previous&&quietGeneration===generation&&quietEligible();
    try{
      const next=await repository.readQuiet(previous,rolePolicy,valid);
      if(!valid()||!next)return false;
      if(next.capacityExceeded){quietOversized=true;return false;}
      if(next.roleChanged){invalidateQuiet('Tool Traceability access changed. Refresh to verify current access.');return true;}
      const policyChanged=!sameProjection(rolePolicy,next.policy);
      const toolsChanged=!sameProjection(previous.tools,next.snapshot.tools);
      const requestsChanged=!sameProjection(previous.requests,next.snapshot.requests);
      const mineChanged=!sameProjection(previous.myRequests,next.snapshot.myRequests);
      const personnelChanged=!sameProjection(previous.personnel,next.snapshot.personnel);
      if(!policyChanged&&!toolsChanged&&!requestsChanged&&!mineChanged&&!personnelChanged)return false;
      const metricsChanged=!sameProjection(dashboardMetrics(previous),dashboardMetrics(next.snapshot));
      // Keep existing scroll hosts in place; no scroll/focus restoration if no DOM change.
      const scrollHosts=new Set([doc.scrollingElement,root,root.querySelector('.ttr-inspections')]);
      for(let node=root.parentElement;node;node=node.parentElement)scrollHosts.add(node);
      const scroll=[...scrollHosts].filter(Boolean).map(node=>[node,node.scrollTop,node.scrollLeft]);
      snapshot={...previous,...next.snapshot};
      if(policyChanged){
        rolePolicy=next.policy;
        canInspect=capabilities.includes('manage_tools')&&allowed('inspection_release');
        render({preserveControls:true});
      }else{
        if(metricsChanged)renderMetrics();
        if(toolsChanged){renderCatalog();renderInspection();}
        if(personnelChanged)renderPeople();
        if(personalOnly?mineChanged:requestsChanged)renderLedger({preserveControls:true});
        if(toolsChanged||personnelChanged)updateValidation();
      }
      for(const [node,top,left] of scroll){if(node.scrollTop!==top)node.scrollTop=top;if(node.scrollLeft!==left)node.scrollLeft=left;}
      return true;
    }catch(error){
      if(!valid())return false;
      if(!quietDenied(error))throw error;
      invalidateQuiet('Tool Traceability access unavailable. Refresh to verify current access.');
      return true;
    }finally{quietBusy=false;}
  }
  for (const zone of root.querySelectorAll('[data-drop]')) {
    zone.addEventListener('dragover', event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; }, options);
    zone.addEventListener('drop', event => {
      event.preventDefault();
      let item;
      try { item = JSON.parse(event.dataTransfer.getData('text/plain')); } catch { return; }
      if (!item) return;
      const kind = zone.dataset.drop;
      if (kind === 'tools' && item.kind === 'tool') chooseTool(snapshot.tools.find(tool => tool.id === item.id));
      if (kind === 'leader' && item.kind === 'Team Leader') choosePerson(snapshot.personnel.find(person => person.id === item.id && person.role === item.kind));
      if (kind === 'members' && item.kind === 'Team Member') choosePerson(snapshot.personnel.find(person => person.id === item.id && person.role === item.kind));
    }, options);
  }
  for (const key of ['start','end','purpose']) {
    input(key).addEventListener('input', () => { draft[key] = input(key).value; updateValidation(); }, options);
  }
  for (const key of ['search','category']) input(key).addEventListener('input', () => { limit = 50; renderCatalog(); }, options);
  action('more').addEventListener('click', () => { limit += 50; renderCatalog(); }, options);
  action('refresh').addEventListener('click', refresh, options);
  action('my').hidden = false;
  action('my').addEventListener('click', () => { personalOnly = !personalOnly; requestFilter = 'All'; renderLedger(); }, options);
  root.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    if (!loaded || busy || !allowed('create_request') || !visible('new_request')) return;
    try {
      reviewed = requestFields(draft, snapshot);
      slot('submit-error').textContent = '';
      const summary = slot('summary');
      summary.replaceChildren(element(doc, 'p', 'Leader: ' + reviewed.name),
        element(doc, 'p', 'Tools: ' + draft.toolIds.map(id => snapshot.tools.find(tool => tool.id === id).name).join(', ')),
        element(doc, 'p', 'Members: ' + draft.memberIds.map(id => snapshot.personnel.find(person => person.id === id).name).join(', ')),
        element(doc, 'p', reviewed.borrowWindow.from + ' → ' + reviewed.borrowWindow.to),
        element(doc, 'p', reviewed.purpose || 'No purpose provided'));
      dialog.showModal();
    } catch (error) { slot('notice').textContent = error.message; }
  }, options);
  action('cancel').addEventListener('click', () => { if (!submitting) dialog.close(); }, options);
  dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); }, options);
  action('submit').addEventListener('click', async () => {
    if (!canSubmit || !allowed('create_request') || !visible('new_request') || !reviewed || busy || !dialog.open || repository.pendingSubmission?.()) return;
    busy = true;
    submitting = true;
    action('submit').disabled = true;
    action('cancel').disabled = true;
    slot('submit-error').textContent = '';
    try {
      const receipt = await repository.submit(reviewed);
      if (abort.signal.aborted) return;
      draft = newDraft(today);
      emptyDraft = newDraft(draft.start);
      reviewed = null;
      dialog.close();
      if (!preview) { personalOnly = true; requestFilter = 'All'; }
      busy = false;
      await refresh();
      if (!abort.signal.aborted) {
        const message = preview ? 'Preview request submitted. No production records changed.' :
          'Request ' + receipt.reference + ' submitted.';
        slot('notice').textContent = loaded ? message : message + ' Refresh to reload the records.';
      }
    } catch (error) {
      if (abort.signal.aborted) return;
      // Preserve inputs. On conflict, load the latest inventory; on an uncertain
      // receipt, use creator-scoped My Requests rather than resending the write.
      dialog.close();
      reviewed = null;
      busy = false;
      await refresh();
      if (!abort.signal.aborted && !slot('notice').textContent.startsWith('Recovered saved request')) {
        slot('notice').textContent = error.message || 'Request could not be submitted.';
      }
    } finally {
      submitting = false;
      if (!abort.signal.aborted) {
        busy = false;
        action('submit').disabled = false;
        action('cancel').disabled = false;
        updateValidation();
      }
    }
  }, options);
  renderDraft();
  const ready = refresh();
  return { ready, refreshQuiet, dispose() { abort.abort(); if (dialog.open) dialog.close(); if (details.open) details.close(); management.dispose(); managementDialogHost.dispose(); root.remove(); } };
}
