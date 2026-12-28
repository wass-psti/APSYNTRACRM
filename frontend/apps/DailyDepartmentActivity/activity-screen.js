import {statuses,supervisorFor,searchPersonnel,teamMembers,departmentScope,filterActivities,taskDeadlineState,manilaCalendarDate,explicitTaskOwnerIds,effectiveTaskOwnerIds} from './activity-model.js';
import {matchesActivityDraft} from './activity-repository.js';
import {WORKTRACER_VIEWS as views} from '../../worktracer-route.js';

// Task Traceability (formerly Daily Department Activity). Presentation only:
// optional task metadata is enabled only by the authoritative snapshot capability.
export const APP_TITLE = 'Task Traceability';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const option = (value,label,selected) => '<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>';
const select = (name,label,rows,selected) => '<label>'+label+'<select name="'+name+'"'+(['status','ownerId'].includes(name)?' aria-label="'+esc(label)+'"':'')+'>'+rows.map(row=>option(row.id,row.name,selected)).join('')+'</select></label>';
const nameOf = (rows,id) => rows.find(row=>row.id===id)?.name ?? 'Unavailable';
const ownerNames = (people,ids) => ids.map(id=>nameOf(people,id)).join(', ');
function ownerPicker(people,fields) {
  const selected=explicitTaskOwnerIds(fields);
  return '<div class="dda-owner-field"><span id="dda-owner-label">Task owners</span><details class="dda-owner-picker"><summary aria-labelledby="dda-owner-label dda-owner-summary"><span id="dda-owner-summary" data-dda-owner-summary>'+esc(selected.length?ownerNames(people,selected):'Same as reporting employee')+'</span></summary><div class="dda-owner-options" role="group" aria-labelledby="dda-owner-label">'+
    people.map(person=>'<label><input type="checkbox" name="ownerIds" value="'+esc(person.id)+'"'+(selected.includes(person.id)?' checked':'')+'><span>'+esc(person.name)+'</span></label>').join('')+
    '</div></details><small>Choose one or more owners. Clear all to use the reporting employee.</small></div>';
}
const manilaDate = manilaCalendarDate;
const deadlineRows = [{id:'overdue',name:'Overdue'},{id:'today',name:'Due today'},{id:'upcoming',name:'Upcoming'},{id:'completed',name:'Completed'},{id:'none',name:'No deadline'}];
const emptyFields = () => ({title:'',details:'',status:'Pending',categoryId:''});
const statusRows = statuses.map(name=>({id:name,name}));
const statusKeys = {'Pending':'pending','In Progress':'progress','Completed':'completed'};
const any = (name,rows) => [{id:'',name},...rows];
const initialsOf = name => String(name||'').trim().split(/\s+/).slice(0,2).map(word=>word[0]||'').join('').toUpperCase() || '?';
const plural = (count,word) => count+' '+word+(count===1?'':'s');
const shortOf = department => department.short||department.name.slice(0,2).toUpperCase();
const glyphs = {
  activities:'<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 9h6M9 13h6M9 17h4"/>',
  pending:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  progress:'<path d="M12 4a8 8 0 1 1-8 8M4 8v4h4"/>',
  completed:'<circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  insights:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  tasks:'<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  people:'<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2c2.6.1 4.3 1.7 4.9 4.8"/>',
  building:'<rect x="5" y="3.5" width="14" height="17" rx="1.5"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10.5 20.5v-4h3v4"/>',
  tag:'<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-6.8 6.8a1 1 0 0 1-1.4 0z"/><circle cx="8" cy="8" r="1.4"/>',
  left:'<path d="m15 6-6 6 6 6"/>',
  right:'<path d="m9 6 6 6-6 6"/>'
};
const glyph = name => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+glyphs[name]+'</svg>';
const heading = (title,description) => '<div class="dda-section-heading"><h2>'+title+'</h2><p>'+description+'</p></div>';
// Day work (tasks, insights) is visually separated from employee configuration.
function navigation(view,busy,available) {
  return '<nav class="dda-view-nav" aria-label="'+APP_TITLE+' views">'+views.map(item=>
    '<button type="button" class="dda-view-button dda-view-'+item.id+'" data-dda-action="view" data-view="'+item.id+'" aria-pressed="'+(view===item.id)+'"'+(busy||!available?' disabled':'')+'>'+glyph(item.icon)+'<span class="dda-label-full">'+esc(item.label)+'</span>'+(item.short?'<span class="dda-label-short" aria-hidden="true">'+esc(item.short)+'</span>':'')+'</button>'
  ).join('')+'</nav>';
}
function viewVisibility(view,scope) {
  return scope.split(' ').includes(view)?'':' hidden';
}
function addDays(date,days) {
  const base=new Date((date||manilaDate())+'T00:00:00Z');
  base.setUTCDate(base.getUTCDate()+days);
  return base.toISOString().slice(0,10);
}
function friendlyDate(date,today) {
  if(!date)return 'All dates';
  const label=new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(new Date(date+'T00:00:00Z'));
  if(date===today)return 'Today · '+label;
  if(date===addDays(today,-1))return 'Yesterday · '+label;
  if(date===addDays(today,1))return 'Tomorrow · '+label;
  return label;
}

// ---------- Employee Setup ----------
// Same pattern as Tasks: search + sections on the left, one clear list in the
// middle, and every create/edit happens in the shared pop-up dialog.
const organizationTabs = [
  {id:'personnel',label:'Employees',hint:'People and their department'},
  {id:'departments',label:'Departments',hint:'Departments and units'},
  {id:'categories',label:'Categories',hint:'Labels for tasks'}
];
const companies=['WASS','WAO','PSTI'];
const lower=value=>String(value??'').trim().toLowerCase();
function organizationNavigation(active,busy,counts) {
  return '<nav class="dda-rail dda-setup-nav" aria-label="Employee Setup sections"><div class="dda-rail-head"><h2>Setup</h2></div><div class="dda-rail-list">'+organizationTabs.map(tab=>
    '<button type="button" class="dda-rail-item dda-org-tab" data-dda-action="organization-view" data-org-view="'+tab.id+'" aria-pressed="'+(active===tab.id)+'"'+(busy?' disabled':'')+'>'+
    '<span class="dda-rail-badge">'+glyph(tab.id==='personnel'?'people':tab.id==='departments'?'building':'tag')+'</span><span class="dda-rail-name"><strong>'+tab.label+'</strong><small>'+tab.hint+'</small></span><span class="dda-rail-count">'+counts[tab.id]+'</span></button>'
  ).join('')+'</div></nav>';
}
function organizationPanel(id,active,content) {
  return '<div class="dda-org-content" data-dda-org-panel="'+id+'"'+(id===active?'':' hidden')+'>'+content+'</div>';
}
function setupHeader(title,description,action) {
  return '<div class="dda-setup-head"><div><h2>'+title+'</h2><p>'+description+'</p></div>'+(action||'')+'</div>';
}
function setupButton(kind,id,label,busy,primary=false) {
  return '<button type="button"'+(primary?' class="dda-primary"':'')+' data-dda-action="setup-edit" data-kind="'+kind+'" data-id="'+esc(id)+'"'+(busy?' disabled':'')+'>'+(primary?glyph('plus'):'')+'<span>'+esc(label)+'</span></button>';
}
function setupSide(snapshot,directoryFilters,active,busy,hidden='') {
  const {directory,categories}=snapshot;
  const counts={personnel:directory.people.length,departments:directory.departments.length,categories:categories.length};
  const search='<form class="dda-search" data-dda-form="directory" role="search"><label class="dda-search-field">'+glyph('search')+'<span class="dda-sr">Search setup</span><input type="search" name="query" value="'+esc(directoryFilters.query)+'" placeholder="Search employees, departments…" autocomplete="off"></label></form>';
  const pending=(directory.unassigned||[]).length;
  return '<aside class="dda-side dda-setup-side" data-dda-views="organization"'+hidden+'>'+search+organizationNavigation(active,busy,counts)+
    (pending?'<button type="button" class="dda-setup-callout" data-dda-action="org-jump" data-org-view="personnel"'+(busy?' disabled':'')+'><strong>'+pending+'</strong><span>'+(pending===1?'person is':'people are')+' waiting to be assigned to a department</span></button>':'')+
    '<p class="dda-management-note">Reporting assignments here only affect Task Traceability. Teams shows the current organizational department; AGT and historical activities remain separate.</p></aside>';
}
function personRow(person,directory,busy,{unassigned=false}={}) {
  const head=unassigned?null:supervisorFor(person,directory);
  const meta=unassigned?['Not assigned to a reporting department']:[person.employeeId,person.position,person.company,head?'Reports to '+head.name:null].filter(Boolean);
  if(Object.hasOwn(person,'organizationalDepartment'))meta.push('Teams department: '+(person.organizationalDepartment??'Unassigned'));
  return '<article class="dda-setup-row'+(unassigned?' is-unassigned':'')+'"><span class="dda-avatar" aria-hidden="true">'+esc(initialsOf(person.name))+'</span>'+
    '<div class="dda-setup-row-main"><strong>'+esc(person.name)+'</strong><p>'+(meta.length?meta.map(esc).join(' · '):'No details yet')+'</p></div>'+
    (person.isHead?'<span class="dda-tag">Supervisor</span>':'')+
    setupButton('person',person.id,unassigned?'Assign':'Edit',busy,unassigned)+'</article>';
}
function renderOrganization(snapshot,directoryFilters,active,busy) {
  const {directory,categories,records}=snapshot;
  const {departments,people}=directory;
  const canManage=Array.isArray(directory.unassigned);
  const available=directory.unassigned||[];
  const term=lower(directoryFilters.query);
  const matching=searchPersonnel(directory,directoryFilters);
  const ids=new Set(matching.map(row=>row.id));
  const visiblePeople=people.filter(row=>ids.has(row.id));
  const visibleUnassigned=available.filter(row=>ids.has(row.id));
  const filtering=Boolean(term||directoryFilters.departmentId);
  const label=department=>department.parentId?nameOf(departments,department.parentId)+' / '+department.name:department.name;
  // Employees: waiting list first, then one group per department.
  const scopeSelect='<form class="dda-setup-filter" data-dda-form="directory-scope"><label class="dda-inline-field"><span class="dda-sr">Reporting department</span><select name="departmentId" aria-label="Reporting department">'+
    any('All departments',departments.map(row=>({id:row.id,name:label(row)}))).map(row=>option(row.id,row.name,directoryFilters.departmentId)).join('')+'</select></label></form>';
  const waiting=canManage&&visibleUnassigned.length?'<section class="dda-setup-group is-waiting"><header><h3>Waiting for assignment</h3><span class="dda-count">'+visibleUnassigned.length+'</span></header>'+visibleUnassigned.map(person=>personRow(person,directory,busy,{unassigned:true})).join('')+'</section>':'';
  // Units are listed right after their parent department.
  const ordered=departments.filter(row=>!row.parentId).flatMap(top=>[top,...departments.filter(row=>row.parentId===top.id)]);
  const groups=ordered.map(department=>{
    const members=visiblePeople.filter(person=>person.departmentId===department.id);
    if(!members.length&&filtering)return '';
    const head=members.find(person=>person.isHead);
    return '<section class="dda-setup-group"><header><h3>'+esc(label(department))+'</h3><span class="dda-count">'+members.length+'</span>'+(head?'<p>Supervisor: '+esc(head.name)+'</p>':'')+'</header>'+
      (members.length?members.map(person=>personRow(person,directory,busy)).join(''):'<p class="dda-org-blank">No employees assigned yet.</p>')+'</section>';
  }).join('');
  const resultLine='<p class="dda-org-result-count">'+matching.length+' matching personnel of '+(people.length+available.length)+'</p>';
  const personnel=setupHeader('Employees',people.length+' assigned'+(canManage?' · '+available.length+' waiting for assignment':''),canManage?scopeSelect:'')+
    (canManage&&snapshot.organizationalReferenceReady===false?'<p class="dda-management-note">Teams department reference is unavailable. Reporting assignments are unchanged.</p>':'')+
    (filtering?resultLine:'')+'<div class="dda-setup-list">'+(waiting+groups||'<div class="dda-empty"><h3>No employees match your search.</h3><p>Try another name, employee ID or department.</p></div>')+'</div>';
  // Departments: top-level rows with their units underneath.
  const departmentRow=(department,unit)=>{
    const assigned=people.filter(person=>person.departmentId===department.id);
    const head=assigned.find(person=>person.isHead);
    const units=departments.filter(row=>row.parentId===department.id).length;
    const meta=[plural(assigned.length,'employee'),units?plural(units,'unit'):null,head?'Supervisor: '+head.name:'No supervisor set'].filter(Boolean);
    return '<article class="dda-setup-row'+(unit?' is-unit':'')+'"><span class="dda-rail-badge">'+esc(shortOf(department))+'</span><div class="dda-setup-row-main"><strong>'+esc(department.name)+'</strong><p>'+meta.map(esc).join(' · ')+'</p></div>'+
      (unit?'<span class="dda-tag">Unit</span>':'')+(canManage?setupButton('department',department.id,'Edit',busy):'')+'</article>';
  };
  const visibleDepartment=row=>!term||lower(row.name).includes(term)||lower(row.short).includes(term);
  const departmentRows=departments.filter(row=>!row.parentId).flatMap(top=>{
    const units=departments.filter(row=>row.parentId===top.id).filter(visibleDepartment);
    if(!visibleDepartment(top)&&!units.length)return [];
    return [departmentRow(top,false),...units.map(unit=>departmentRow(unit,true))];
  }).join('');
  const departmentContent=setupHeader('Departments','Departments are reporting scopes. A unit sits under one top-level department.',canManage?setupButton('department','','New department',busy,true):'')+
    '<div class="dda-setup-list"><section class="dda-setup-group">'+(departmentRows||'<p class="dda-org-blank">No departments match your search.</p>')+'</section></div>';
  // Categories: name and how many tasks use it.
  const categoryRows=categories.filter(row=>!term||lower(row.name).includes(term)).map(category=>{
    const used=records.filter(row=>row.categoryId===category.id).length;
    return '<article class="dda-setup-row"><span class="dda-rail-badge">'+glyph('tag')+'</span><div class="dda-setup-row-main"><strong>'+esc(category.name)+'</strong><p>Used by '+plural(used,'task')+'</p></div>'+setupButton('category',category.id,'Edit',busy)+'</article>';
  }).join('');
  const categoryContent=setupHeader('Categories','Labels used to classify and filter tasks.',setupButton('category','','New category',busy,true))+
    '<div class="dda-setup-list"><section class="dda-setup-group">'+(categoryRows||(categories.length?'<p class="dda-org-blank">No categories match your search.</p>':'<div class="dda-empty"><span class="dda-empty-icon">'+glyph('tag')+'</span><h3>No categories yet</h3><p>Create your first category with <strong>New category</strong>.</p></div>'))+'</section></div>';
  return '<section class="dda-panel dda-setup-panel">'+organizationPanel('personnel',active,personnel)+
    organizationPanel('departments',active,departmentContent)+organizationPanel('categories',active,categoryContent)+'</section>';
}
// One pop-up for every Employee Setup edit, matching the task composer.
function setupDialog(snapshot,setupEditor,disabled,{error='',busy=false}={}) {
  const {directory,categories}=snapshot;
  const {departments}=directory;
  const {kind,id}=setupEditor;
  let title,description,body,submit;
  if(kind==='person'){
    const row=directory.people.find(item=>item.id===id);
    const source=(directory.unassigned||[]).find(item=>item.id===id);
    const person=row||source||{};
    title=row?'Edit employee':'Assign employee';
    description=row?'Update department, supervisor and reporting details.':'Place this person in a department so tasks can be assigned to them.';
    body='<input type="hidden" name="id" value="'+esc(id)+'">'+
      '<label class="dda-span-2">Display name<input name="name" required maxlength="160" value="'+esc(person.name)+'"'+(source?' readonly':'')+'></label>'+
      select('departmentId','Department',any('Choose department',departments.map(item=>({id:item.id,name:item.parentId?nameOf(departments,item.parentId)+' / '+item.name:item.name}))),row?.departmentId||'')+
      select('company','Company',[{id:'',name:'Not specified'},...companies.map(name=>({id:name,name}))],row?.company||'')+
      '<label>Employee ID<input name="employeeId" maxlength="80" value="'+esc(row?.employeeId)+'"></label><label>Position<input name="position" maxlength="120" value="'+esc(row?.position)+'"></label>'+
      '<label class="dda-checkbox dda-span-2"><input type="checkbox" name="isHead"'+(row?.isHead?' checked':'')+'> Supervisor of this department or unit</label>'+
      '<p class="dda-span-2 dda-form-hint">Making someone supervisor replaces the current supervisor of that department. Unverified details may be left blank.</p>';
    submit='Save employee';
  } else if(kind==='department'){
    const row=departments.find(item=>item.id===id);
    const hasUnits=Boolean(row&&departments.some(item=>item.parentId===row.id));
    title=row?'Edit department':'New department';
    description='Departments group employees for task reporting.';
    body='<input type="hidden" name="id" value="'+esc(id)+'">'+
      '<label class="dda-span-2">Department name<input name="name" required maxlength="120" value="'+esc(row?.name)+'"></label>'+
      '<label>Abbreviation<input name="short" maxlength="8" value="'+esc(row?.short)+'" placeholder="e.g. OPS"></label>'+
      (hasUnits?'<div class="dda-locked-scope"><span>Parent department</span><strong>None (top level)</strong><small>It has units, so it stays top level.</small></div>':
        select('parentId','Parent department',any('None (top level)',departments.filter(item=>!item.parentId&&item.id!==id)),row?.parentId||''));
    submit='Save department';
  } else {
    const row=categories.find(item=>item.id===id);
    title=row?'Edit category':'New category';
    description='Category names must be unique.';
    body='<input type="hidden" name="id" value="'+esc(id)+'"><label class="dda-span-2">Category name<input name="name" required maxlength="120" value="'+esc(row?.name)+'"></label>';
    submit='Save category';
  }
  const alert=error?'<div class="dda-modal-alert" role="alert"><p>'+esc(error)+'</p></div>':'';
  return '<dialog class="dda-modal" data-dda-modal aria-labelledby="dda-setup-title"><section class="dda-panel dda-editor dda-editor-open"><div class="dda-compose-head"><span class="dda-compose-icon">'+glyph(kind==='person'?'people':kind==='department'?'building':'tag')+'</span><div class="dda-section-heading"><h2 id="dda-setup-title">'+title+'</h2><p>'+description+'</p></div><button type="button" class="dda-modal-close" data-dda-action="close-editor" aria-label="Close dialog">&times;</button></div>'+alert+
    '<form data-dda-form="'+kind+'"><fieldset'+disabled+'>'+body+'<div class="dda-actions"><button class="dda-primary" type="submit">'+submit+'</button><button type="button" data-dda-action="close-editor">Cancel</button></div></fieldset></form></section></dialog>';
}

// Counts use the same filtered records as the activity register.
function insightCounts(records) {
  return {total:records.length,pending:records.filter(row=>row.status==='Pending').length,
    progress:records.filter(row=>row.status==='In Progress').length,
    completed:records.filter(row=>row.status==='Completed').length};
}
function insightMetric(label,value,description,icon) {
  return '<div class="dda-insight-metric"><div><span>'+label+'</span><strong>'+value+'</strong><p>'+description+'</p></div><span class="dda-metric-icon">'+glyph(icon)+'</span></div>';
}
function completionRate(counts) {
  return counts.total?Math.round(counts.completed/counts.total*100):null;
}
function reportingOverview(snapshot,records,filters,busy) {
  const {directory}=snapshot;
  const {departments,people}=directory;
  const members=teamMembers(directory,snapshot.records,filters);
  const counts=insightCounts(records);
  const contributors=new Set(records.map(row=>row.personId)).size;
  const rate=completionRate(counts);
  const selected=departments.find(row=>row.id===filters.departmentId);
  const summary='<div class="dda-insight-summary" aria-label="Team reporting totals">'+
    insightMetric('Personnel in scope',members.length,'Current and historical contributors','activities')+
    insightMetric('Matching tasks',counts.total,'Within the applied filters','progress')+
    insightMetric('Active contributors',contributors,'People with matching tasks','pending')+
    insightMetric('Completion rate',rate===null?'&mdash;':rate+'%',rate===null?'No matching tasks':counts.completed+' of '+counts.total+' completed','completed')+'</div>';
  const cards=departments.filter(row=>!row.parentId).map(department=>{
    const scope=departmentScope(departments,department.id);
    const totals=insightCounts(records.filter(row=>scope.has(row.departmentId)));
    const count=people.filter(person=>scope.has(person.departmentId)).length;
    const reporting=new Set(records.filter(row=>scope.has(row.departmentId)).map(row=>row.personId)).size;
    const percent=completionRate(totals);
    const active=selected&&scope.has(selected.id);
    return '<article class="dda-insight-department'+(active?' is-selected':'')+'" data-insight-department="'+esc(department.id)+'">'+
      '<div class="dda-insight-dept-head"><span class="dda-org-initial">'+esc(department.short||department.name.slice(0,2).toUpperCase())+'</span><div><h3>'+esc(department.name)+'</h3><p>'+count+' assigned personnel</p></div>'+(active?'<span class="dda-org-tag">Selected</span>':'')+'</div>'+
      '<div class="dda-insight-dept-metrics"><div><strong>'+totals.total+'</strong><span>Tasks</span></div><div><strong>'+reporting+'</strong><span>Reporting</span></div><div><strong>'+totals.completed+'</strong><span>Completed</span></div></div>'+
      '<div class="dda-insight-progress"><div><span>Completion</span><strong>'+(percent===null?'&mdash;':percent+'%')+'</strong></div><progress value="'+totals.completed+'" max="'+(totals.total||1)+'" aria-label="'+esc(department.name)+' activity completion"></progress><p>'+(selected&&!active?'Outside selected department':percent===null?'No matching tasks':totals.completed+' of '+totals.total+' completed')+'</p></div>'+
      '<div class="dda-insight-actions"><button type="button" class="dda-insight-team" data-dda-action="team" data-id="'+esc(department.id)+'"'+(busy?' disabled':'')+'>View team</button><button type="button" data-dda-action="open-tasks" data-id="'+esc(department.id)+'"'+(busy?' disabled':'')+'>Open tasks <span aria-hidden="true">→</span></button></div></article>';
  }).join('');
  const roster=members.map(person=>{
    const totals=insightCounts(records.filter(row=>row.personId===person.id));
    const initials=person.name.trim().split(/\s+/).slice(0,2).map(word=>word[0]||'').join('').toUpperCase();
    return '<tr class="dda-insight-person"><th scope="row"><div class="dda-insight-person-name"><span class="dda-org-initial" aria-hidden="true">'+esc(initials)+'</span><div><strong>'+esc(person.name)+'</strong><p>'+esc(person.formerContributor?'Former contributor · Current: ':'')+esc(nameOf(departments,person.departmentId))+'</p></div></div></th>'+
      '<td>'+totals.total+'</td><td>'+totals.pending+'</td><td>'+totals.progress+'</td><td>'+totals.completed+'</td></tr>';
  }).join('');
  const personnel='<section class="dda-panel dda-insight-roster"><div class="dda-insight-section-head">'+heading('Personnel task overview ('+members.length+')','Individual task counts reflect the same applied filters.')+'<span class="dda-count">'+contributors+' reporting</span></div>'+
    (roster?'<div class="dda-insight-table-scroll" role="region" aria-label="Personnel activity table" tabindex="0"><table class="dda-insight-table"><thead><tr><th scope="col">Personnel</th><th scope="col">Total</th><th scope="col">Pending</th><th scope="col">In progress</th><th scope="col">Completed</th></tr></thead><tbody>'+roster+'</tbody></table></div>':'<div class="dda-empty"><h3>No personnel match the selected filters.</h3><p>Adjust the department or personnel filter to review another team.</p></div>')+'</section>';
  return '<section class="dda-reporting"><div class="dda-insight-heading"><div><span class="dda-eyebrow">REPORTING / TEAM PERFORMANCE</span><h2>Team Insights</h2><p>Compare task volume, completion and individual contributions per department.</p></div><div class="dda-insight-scope"><span>Reporting scope</span><strong>'+(selected?esc(selected.name):'All departments')+'</strong><p>'+esc(filters.date||'All dates')+'</p></div></div>'+summary+
    '<section class="dda-panel dda-insight-departments">'+heading('Department task overview','Assigned personnel reflect current reporting scopes; task counts follow the applied filters.')+
    (cards?'<div class="dda-insight-department-grid">'+cards+'</div>':'<p>No departments available.</p>')+'</section>'+personnel+'</section>';
}


// ---------- Tasks view ----------
function statusCounts(rows) {
  const counts={total:rows.length};
  for(const status of statuses)counts[statusKeys[status]]=rows.filter(row=>row.status===status).length;
  return counts;
}
function statusBar(counts) {
  if(!counts.total)return '<span class="dda-statusbar is-empty" aria-hidden="true"></span>';
  return '<span class="dda-statusbar" aria-hidden="true">'+['pending','progress','completed'].map(key=>
    counts[key]?'<i class="is-'+key+'" style="flex-grow:'+counts[key]+'"></i>':'').join('')+'</span>';
}
// Status tiles double as one-click status filters.
function metric(label,value,key,active,busy) {
  const status=key==='activities'?'':label;
  return '<button type="button" class="dda-metric dda-chip-filter dda-metric-'+key+'" data-dda-action="status-filter" data-status="'+esc(status)+'" aria-pressed="'+active+'"'+(busy?' disabled':'')+'>'+
    '<span class="dda-dot" aria-hidden="true"></span><span class="dda-metric-copy"><span>'+esc(label)+'</span><strong>'+value+'</strong></span></button>';
}
function departmentRail(snapshot,filters,busy) {
  const {directory:{departments,people}}=snapshot;
  const base=filterActivities(snapshot.records,{...filters,departmentId:''},departments);
  const item=(id,label,badge,meta,rows,unit)=>{
    const counts=statusCounts(rows);
    return '<button type="button" class="dda-rail-item'+(unit?' is-unit':'')+'" data-dda-action="department" data-id="'+esc(id)+'" aria-pressed="'+(filters.departmentId===id)+'"'+(busy?' disabled':'')+'>'+
      '<span class="dda-rail-badge">'+esc(badge)+'</span><span class="dda-rail-name"><strong>'+esc(label)+'</strong><small>'+esc(meta)+'</small></span>'+
      '<span class="dda-rail-count" title="'+counts.total+' tasks">'+counts.total+'</span>'+statusBar(counts)+'</button>';
  };
  const peopleIn=scope=>people.filter(person=>scope.has(person.departmentId)).length;
  const rows=[item('','All departments','ALL',plural(people.length,'employee'),base,false)];
  for(const department of departments.filter(row=>!row.parentId)){
    const scope=departmentScope(departments,department.id);
    rows.push(item(department.id,department.name,shortOf(department),plural(peopleIn(scope),'employee'),base.filter(row=>scope.has(row.departmentId)),false));
    for(const unit of departments.filter(row=>row.parentId===department.id)){
      const unitScope=new Set([unit.id]);
      rows.push(item(unit.id,unit.name,shortOf(unit),plural(peopleIn(unitScope),'employee'),base.filter(row=>row.departmentId===unit.id),true));
    }
  }
  return '<nav class="dda-rail" aria-label="Departments"><div class="dda-rail-head"><h2>Departments</h2></div><div class="dda-rail-list">'+rows.join('')+'</div>'+
    '<div class="dda-rail-legend" aria-hidden="true"><span><i class="is-pending"></i>Pending</span><span><i class="is-progress"></i>In progress</span><span><i class="is-completed"></i>Completed</span></div></nav>';
}
function scopePeople(directory,departmentId) {
  if(!departmentId)return directory.people;
  const scope=departmentScope(directory.departments,departmentId);
  return directory.people.filter(person=>scope.has(person.departmentId));
}
function taskEntry(row,people,departments,categories,disabled,{showPerson,locked,taskManagementEnabled,today}) {
  const sub=[showPerson?nameOf(people,row.personId):null,nameOf(departments,row.departmentId),row.date].filter(Boolean);
  const taskMeta=taskManagementEnabled?'<p class="dda-details">Owner: '+esc(ownerNames(people,effectiveTaskOwnerIds(row)))+' · Deadline: '+esc(row.dueDate||'None')+' · '+esc(deadlineRows.find(item=>item.id===taskDeadlineState(row,today))?.name||'')+'</p>':'';
  const history=taskManagementEnabled&&row.assignmentHistory?.length?'<details class="dda-details"><summary>Assignment history</summary>'+row.assignmentHistory.map(item=>'<p>'+esc(ownerNames(people,item.fromOwnerIds||[item.fromOwnerId]))+' → '+esc(ownerNames(people,item.toOwnerIds||[item.toOwnerId]))+' · '+esc(item.recordedAt)+'</p>').join('')+'</details>':'';
  const statusControl='<label class="dda-quick-status-label"><span class="dda-sr">Status</span><select class="dda-quick-status" data-dda-quick-status data-id="'+esc(row.id)+'" data-status="'+esc(row.status)+'" aria-label="Change status of '+esc(row.title)+'"'+(disabled||locked?' disabled':'')+'>'+statusRows.map(item=>option(item.id,item.name,row.status)).join('')+'</select></label>';
  return '<article class="dda-entry" data-status="'+esc(row.status)+'"><div class="dda-entry-content"><div class="dda-entry-heading"><div><h3>'+esc(row.title)+'</h3><p>'+sub.map(esc).join(' · ')+'</p></div></div>'+
    '<div class="dda-record-meta"><span class="dda-status" data-status="'+esc(row.status)+'">'+esc(row.status)+'</span><span class="dda-entry-category">'+esc(row.categoryId?nameOf(categories,row.categoryId):'Uncategorized')+'</span></div>'+
    taskMeta+history+(row.details?'<p class="dda-details">'+esc(row.details)+'</p>':'')+'</div>'+
    '<div class="dda-entry-actions">'+statusControl+'<button type="button" data-dda-action="edit" data-id="'+esc(row.id)+'"'+disabled+'>Edit</button><button type="button" class="dda-delete" data-dda-action="delete" data-id="'+esc(row.id)+'"'+disabled+'>Delete</button></div></article>';
}
function groupedTasks(snapshot,records,filters,editor,disabled,groupBy,today) {
  const {directory,categories}=snapshot;
  const {departments,people}=directory;
  const lockedId=editor?.activityId||'';
  if(groupBy==='status'){
    return '<div class="dda-register-list dda-board">'+statuses.map(status=>{
      const rows=records.filter(row=>row.status===status);
      return '<section class="dda-board-column" data-status="'+esc(status)+'"><header><span class="dda-status" data-status="'+esc(status)+'">'+esc(status)+'</span><span class="dda-count">'+rows.length+'</span></header>'+
        (rows.length?rows.map(row=>taskEntry(row,people,departments,categories,disabled,{showPerson:true,locked:row.id===lockedId,taskManagementEnabled:snapshot.taskManagementEnabled,today})).join(''):'<p class="dda-board-empty">No tasks</p>')+'</section>';
    }).join('')+'</div>';
  }
  const order=[];
  const byPerson=new Map();
  for(const row of records){
    if(!byPerson.has(row.personId)){byPerson.set(row.personId,[]);order.push(row.personId);}
    byPerson.get(row.personId).push(row);
  }
  order.sort((a,b)=>nameOf(people,a).localeCompare(nameOf(people,b)));
  return '<div class="dda-register-list">'+order.map(personId=>{
    const person=people.find(row=>row.id===personId)||{id:personId,name:'Unavailable',departmentId:''};
    const rows=byPerson.get(personId);
    const counts=statusCounts(rows);
    const head=person.departmentId?supervisorFor(person,directory):null;
    const meta=[person.position,nameOf(departments,person.departmentId),head?'Reports to '+head.name:null].filter(Boolean);
    return '<section class="dda-person-group"><header class="dda-person-head"><span class="dda-avatar" aria-hidden="true">'+esc(initialsOf(person.name))+'</span><div class="dda-person-name"><strong>'+esc(person.name)+'</strong><p>'+meta.map(esc).join(' · ')+'</p></div>'+
      '<div class="dda-person-counts" aria-label="'+esc(person.name)+' task status counts">'+['pending','progress','completed'].map(key=>'<span class="is-'+key+'" title="'+key+'">'+counts[key]+'</span>').join('')+'</div>'+
      '<button type="button" class="dda-person-add" data-dda-action="new-task" data-person="'+esc(personId)+'"'+disabled+'>'+glyph('plus')+'<span>Add task</span></button></header>'+
      rows.map(row=>taskEntry(row,people,departments,categories,disabled,{showPerson:false,locked:row.id===lockedId,taskManagementEnabled:snapshot.taskManagementEnabled,today})).join('')+'</section>';
  }).join('')+'</div>';
}
// People in scope who have no task on the selected date: the traceability gap.
function unreported(snapshot,records,filters,disabled) {
  if(!filters.date||filters.personId||filters.status||filters.categoryId||filters.ownerId||filters.deadline||String(filters.query||'').trim())return '';
  const reported=new Set(records.map(row=>row.personId));
  const missing=scopePeople(snapshot.directory,filters.departmentId).filter(person=>!reported.has(person.id));
  if(!missing.length)return '';
  return '<details class="dda-unreported"'+(records.length?'':' open')+'><summary><span>No tasks recorded yet</span><span class="dda-count">'+missing.length+' '+(missing.length===1?'employee':'employees')+'</span></summary><div class="dda-unreported-list">'+
    missing.map(person=>'<button type="button" class="dda-chip" data-dda-action="new-task" data-person="'+esc(person.id)+'"'+disabled+'><span class="dda-avatar" aria-hidden="true">'+esc(initialsOf(person.name))+'</span>'+esc(person.name)+'<span class="dda-chip-add">'+glyph('plus')+'</span></button>').join('')+'</div></details>';
}
function composer(snapshot,filters,editor,fields,disabled,{error='',requiresReload=false,busy=false}={}) {
  const {directory:{people},categories}=snapshot;
  const isNew=!editor.activityId;
  let who;
  if(isNew){
    const inScope=scopePeople(snapshot.directory,filters.departmentId);
    const choices=inScope.some(person=>person.id===editor.personId)?inScope:[...inScope,...people.filter(person=>person.id===editor.personId)];
    who=select('personId','Assigned to',choices,editor.personId)+'<label>Task date<input type="date" name="date" required value="'+esc(editor.date)+'"></label>';
  } else {
    who='<div class="dda-locked-scope"><span>Assigned to</span><strong>'+esc(nameOf(people,editor.personId))+'</strong><small>Owner and date stay fixed after a task is created.</small></div><div class="dda-locked-scope"><span>Task date</span><strong>'+esc(editor.date)+'</strong></div>';
  }
  if(snapshot.taskManagementEnabled){
    who=who.replace('Assigned to','Reporting employee').replace('Owner and date stay fixed after a task is created.','Reporting employee and date stay fixed after a task is created.');
    who+=(snapshot.multiTaskOwnersEnabled?ownerPicker(people,fields):select('ownerId','Task owner',any('Same as reporting employee',people),fields.ownerId||''))+'<label>Due date (optional)<input type="date" name="dueDate" value="'+esc(fields.dueDate||'')+'"></label>';
  }
  const alert=error?'<div class="dda-modal-alert" role="alert"><p>'+esc(error)+'</p>'+(requiresReload?'<button type="button" data-dda-action="refresh"'+(busy?' disabled':'')+'>Reload latest data</button>':'')+'</div>':'';
  // Rendered as a native modal dialog: it opens in the top layer above the task list.
  return '<dialog class="dda-modal" data-dda-modal aria-labelledby="dda-modal-title"><section class="dda-panel dda-editor dda-editor-open"><div class="dda-compose-head"><span class="dda-compose-icon">'+glyph(isNew?'plus':'activities')+'</span><div class="dda-section-heading"><h2 id="dda-modal-title">'+(isNew?'New task':'Edit task')+'</h2><p>'+(isNew?'Assign a task to an employee in this department.':esc(nameOf(people,editor.personId))+' · '+esc(editor.date))+'</p></div><button type="button" class="dda-modal-close" data-dda-action="close-editor" aria-label="Close dialog">&times;</button></div>'+alert+
    '<form data-dda-form="activity"><fieldset'+disabled+'>'+who+'<label>Task title<input name="title" required maxlength="160" value="'+esc(fields.title)+'" placeholder="What needs to be done?"></label><label>Details<textarea name="details" maxlength="2000" rows="3" placeholder="Notes, references, outcome">'+esc(fields.details)+'</textarea></label>'+
    select('status','Status',statusRows,fields.status)+select('categoryId','Category',any('Uncategorized',categories),fields.categoryId)+
    '<div class="dda-actions"><button class="dda-primary" type="submit">Save task</button><button type="button" data-dda-action="close-editor">Close (keep draft)</button><button type="button" class="dda-link-button" data-dda-action="discard">Discard draft</button></div></fieldset></form></section></dialog>';
}

export function renderActivityScreen({snapshot,records,filters,editor,fields,busy,notice,error,requiresReload,directoryFilters={query:'',departmentId:''},view='activities',organizationView='personnel',groupBy='person',today=manilaDate(),setupEditor=null}) {
  const disabled = busy || requiresReload ? ' disabled' : '';
  const off = busy ? ' disabled' : '';
  // Slim app bar: title on the left, views and refresh on the right.
  const top = '<header class="dda-heading dda-appbar"><h1 class="dda-title" title="Assign, track and review tasks across every department.">'+APP_TITLE+'</h1>'+
    '<div class="dda-header-actions">'+navigation(view,busy,Boolean(snapshot))+'<button type="button" class="dda-refresh dda-icon-button" data-dda-action="refresh" aria-label="Refresh" title="Refresh"'+off+'>'+glyph('refresh')+'</button></div></header>';
  const messages = '<p role="status" data-dda-notice>'+esc(notice)+'</p><p role="alert" data-dda-error>'+esc(error)+'</p>';
  if (!snapshot) return '<section class="dda-app" data-view="'+esc(view)+'">'+top+messages+'<p class="dda-loading">'+ (busy?'Loading tasks…':'Task service unavailable. Refresh to retry.')+'</p></section>';
  const {directory,categories} = snapshot;
  const {departments,people}=directory;
  const filterPeople=scopePeople(directory,filters.departmentId);
  const scopeName=filters.departmentId?nameOf(departments,filters.departmentId):'All departments';
  const selectedDepartment=departments.find(row=>row.id===filters.departmentId);
  const supervisor=selectedDepartment?people.find(person=>person.departmentId===selectedDepartment.id&&person.isHead):null;
  const scopeMeta=[plural(filterPeople.length,'employee'),selectedDepartment?.parentId?'Unit of '+nameOf(departments,selectedDepartment.parentId):null,supervisor?'Supervisor: '+supervisor.name:null].filter(Boolean);
  const active=Boolean(filters.departmentId||filters.personId||filters.status||filters.categoryId||filters.ownerId||filters.deadline||String(filters.query||'').trim());
  // 1. Search: first and leftmost. 2. Departments. Everything else sits once in the toolbar.
  const search='<form class="dda-search" data-dda-form="search" role="search"><label class="dda-search-field">'+glyph('search')+'<span class="dda-sr">Search tasks</span><input type="search" name="query" value="'+esc(filters.query)+'" placeholder="Search tasks, details…" autocomplete="off"></label></form>';
  const side='<aside class="dda-side" data-dda-views="activities insights"'+viewVisibility(view,'activities insights')+'>'+search+departmentRail(snapshot,filters,busy)+'</aside>';
  const stats = '<div class="dda-stats" role="group" aria-label="Activity totals">'+metric('All',records.length,'activities',!filters.status,busy)+statuses.map(status=>metric(status,records.filter(row=>row.status===status).length,statusKeys[status],filters.status===status,busy)).join('')+'</div>';
  const dateNav='<div class="dda-date-nav" role="group" aria-label="Task date">'+
    '<div class="dda-joined"><button type="button" class="dda-icon-button" data-dda-action="date-shift" data-days="-1" aria-label="Previous day"'+off+'>'+glyph('left')+'</button>'+
    '<label class="dda-date-field"><span class="dda-sr">Task date</span><input type="date" name="date" value="'+esc(filters.date)+'"></label>'+
    '<button type="button" class="dda-icon-button" data-dda-action="date-shift" data-days="1" aria-label="Next day"'+off+'>'+glyph('right')+'</button></div>'+
    '<div class="dda-segmented"><button type="button" data-dda-action="date-set" data-date="'+esc(today)+'" aria-pressed="'+(filters.date===today)+'"'+off+'>Today</button>'+
    '<button type="button" data-dda-action="date-set" data-date="" aria-pressed="'+(!filters.date)+'"'+off+'>All dates</button></div></div>';
  const toolbar='<form class="dda-toolbar" data-dda-form="filters" data-dda-views="activities insights"'+viewVisibility(view,'activities insights')+'>'+
    '<div class="dda-toolbar-row">'+stats+'<div class="dda-toolbar-fields">'+
    '<label class="dda-inline-field"><span class="dda-sr">Employee</span><select name="personId" aria-label="Employee">'+any('All employees',filterPeople).map(row=>option(row.id,row.name,filters.personId)).join('')+'</select></label>'+
    '<label class="dda-inline-field"><span class="dda-sr">Category</span><select name="categoryId" aria-label="Category">'+any('All categories',categories).map(row=>option(row.id,row.name,filters.categoryId)).join('')+'</select></label>'+
    (snapshot.taskManagementEnabled?'<label class="dda-inline-field"><span class="dda-sr">Task owner</span><select name="ownerId" aria-label="Task owner">'+any('All owners',people).map(row=>option(row.id,row.name,filters.ownerId||'')).join('')+'</select></label><label class="dda-inline-field"><span class="dda-sr">Deadline</span><select name="deadline" aria-label="Deadline">'+any('All deadlines',deadlineRows).map(row=>option(row.id,row.name,filters.deadline||'')).join('')+'</select></label>':'')+
    (active?'<button type="button" class="dda-link-button dda-clear-filters" data-dda-action="clear-filters"'+off+'>Clear filters</button>':'')+
    '</div></div></form>';
  const scopeBar='<div class="dda-scope" data-dda-views="activities insights"'+viewVisibility(view,'activities insights')+'><div class="dda-scope-text"><span class="dda-eyebrow">'+esc(friendlyDate(filters.date,today))+'</span><h2>'+esc(scopeName)+'</h2><p>'+scopeMeta.map(esc).join(' · ')+'</p></div>'+dateNav+'</div>';
  const noPeople=!people.length;
  const quickRecord='<form class="dda-quick-record" data-dda-form="new"><fieldset'+disabled+'><button class="dda-primary dda-new-activity" type="submit"'+(noPeople?' disabled':'')+'>'+glyph('plus')+'<span>New task</span></button></fieldset></form>';
  const groupToggle='<div class="dda-segmented dda-group-toggle" role="group" aria-label="Group tasks by">'+[['person','By employee'],['status','By status']].map(([id,label])=>
    '<button type="button" data-dda-action="group" data-group="'+id+'" aria-pressed="'+(groupBy===id)+'">'+label+'</button>').join('')+'</div>';
  const emptyCopy=noPeople?'<h3>No personnel available.</h3><p>Assign employees to departments in Employee Setup before creating tasks.</p><button type="button" data-dda-action="goto-view" data-target="organization">Open Employee Setup</button>':
    '<h3>No matching tasks.</h3><p>Create a task with <strong>New task</strong>'+(active?', or clear filters to broaden your results.':'.')+'</p>';
  const list = '<section class="dda-panel dda-records"><div class="dda-list-heading"><div class="dda-list-title"><h2>Tasks</h2><span class="dda-count">'+records.length+'</span></div><div class="dda-list-tools">'+groupToggle+quickRecord+'</div></div>'+
    (editor?composer(snapshot,filters,editor,fields,disabled,{error,requiresReload,busy}):'')+
    (records.length?groupedTasks(snapshot,records,filters,editor,disabled,groupBy,today):'<div class="dda-empty dda-activity-empty"><span class="dda-empty-icon">'+glyph('activities')+'</span>'+emptyCopy+'</div>')+
    unreported(snapshot,records,filters,disabled)+'</section>';
  return '<section class="dda-app" data-view="'+esc(view)+'">'+top+messages+'<div class="dda-body">'+side+setupSide(snapshot,directoryFilters,organizationView,busy,viewVisibility(view,'organization'))+'<div class="dda-main">'+scopeBar+toolbar+
    '<div class="dda-layout" data-dda-views="activities"'+viewVisibility(view,'activities')+'>'+list+'</div>'+
    '<div class="dda-view-region" data-dda-views="insights"'+viewVisibility(view,'insights')+'>'+reportingOverview(snapshot,records,filters,busy)+'</div>'+
    '<div class="dda-management" data-dda-views="organization"'+viewVisibility(view,'organization')+'>'+renderOrganization(snapshot,directoryFilters,organizationView,busy)+'</div></div></div>'+
    (setupEditor&&!editor?setupDialog(snapshot,setupEditor,disabled,{error,busy}):'')+'</section>';
}

// The CRM host owns the controller and must call dispose on route exit.
export function mountDailyDepartmentActivity(host,controller,{
  today=manilaDate(),confirmDelete=()=>window.confirm('Delete this task?'),
  initialView='activities',onViewChange=()=>{}
}={}) {
  let snapshot=null,editor=null,fields=emptyFields(),notice='',error='',busy=false,disposed=false;
  let filters={date:today,departmentId:'',personId:'',status:'',categoryId:'',query:'',ownerId:'',deadline:'',today};
  let directoryFilters={query:'',departmentId:''};
  let view=views.some(item=>item.id===initialView)?initialView:'activities';
  let organizationView='personnel',groupBy='person',setupEditor=null,paintRevision=0;
  function switchOrganizationView(next) {
    if(!snapshot||!organizationTabs.some(tab=>tab.id===next))return;
    organizationView=next;
    for(const panel of host.querySelectorAll('[data-dda-org-panel]'))panel.hidden=panel.dataset.ddaOrgPanel!==next;
    for(const button of host.querySelectorAll('[data-dda-action="organization-view"]'))button.setAttribute('aria-pressed',String(button.dataset.orgView===next));
  }
  // Keep the mounted forms intact when changing views, including unsaved inputs.
  function switchView(next) {
    if(disposed||!views.some(item=>item.id===next))return false;
    if(view===next)return true;
    if(editor||setupEditor||(busy&&snapshot))return false;
    view=next;paintRevision++;
    const app=host.querySelector('.dda-app');
    if(app)app.dataset.view=view;
    for(const region of host.querySelectorAll('[data-dda-views]')){
      region.hidden=!region.dataset.ddaViews.split(' ').includes(view);
    }
    for(const button of host.querySelectorAll('[data-dda-action="view"]')){
      button.setAttribute('aria-pressed',String(button.dataset.view===view));
    }
    return true;
  }
  function selectLocalView(next) {
    if(next!==view&&switchView(next))onViewChange(view);
  }
  function paint() {
    if (disposed) return;
    paintRevision++;
    const focused=host.ownerDocument?.activeElement;
    const searchForm=focused?.name==='query'&&host.contains(focused)?focused.closest?.('form[data-dda-form="search"],form[data-dda-form="directory"]'):null;
    const keepSearch=searchForm?{form:searchForm.dataset.ddaForm,start:focused.selectionStart,end:focused.selectionEnd}:null;
    host.innerHTML=renderActivityScreen({snapshot,records:snapshot?controller.getRecords(filters):[],filters,editor,fields,busy,notice,error,directoryFilters,view,organizationView,groupBy,today,setupEditor,requiresReload:controller.requiresReload});
    if(keepSearch){
      const input=host.querySelector('form[data-dda-form="'+keepSearch.form+'"] [name="query"]');
      if(input){input.focus();try{input.setSelectionRange(keepSearch.start,keepSearch.end);}catch{/* search inputs may not expose selection */}}
    }
    const dialog=host.querySelector('dialog[data-dda-modal]');
    if(dialog){
      dialog.addEventListener('cancel',onDialogCancel);
      try{dialog.showModal();}catch{dialog.setAttribute('open','');}
    }
  }
  function closeEditor() {editor=null;setupEditor=null;fields=emptyFields();paint();}
  // Escape is the native keyboard equivalent of the explicit Cancel control.
  function onDialogCancel(event) {event.preventDefault();if(!busy)closeEditor();}
  function messages() {
    if(disposed)return;
    host.querySelector('[data-dda-notice]').textContent=notice;
    host.querySelector('[data-dda-error]').textContent=error;
  }
  async function run(work) {
    if(busy||disposed)return;
    busy=true;error='';notice='';paint();
    try {await work();}
    catch(e){error=e instanceof Error?e.message:'Task operation failed.';}
    finally{busy=false;paint();}
  }
  function acceptLoaded(next) {
    snapshot=next;
    const recovered=next.recoveries||[];
    if(!recovered.length)return;
    const rejected=recovered.find(item=>item.outcome==='rejected');
    const warning=recovered.find(item=>item.warning)?.warning;
    for(const item of recovered){
      if(item.outcome==='committed'&&editor&&item.scope&&
         ['personId','date','activityId'].every(key=>(editor[key]||'')===(item.scope[key]||''))&&
         matchesActivityDraft(fields,item.record)){editor=null;fields=emptyFields();}
    }
    notice=warning||(rejected?'Previous request was rejected. Your draft is retained for review.':'Previous request confirmed without a duplicate save.');
    if(rejected)error=rejected.reason;
  }
  function openEditor(scope,initial) {
    editor=scope;fields=initial;
    try {const recovered=controller.recoverDraft(scope);if(recovered){fields={...initial,...recovered};if(snapshot.multiTaskOwnersEnabled&&!Object.hasOwn(recovered,'ownerIds')&&Object.hasOwn(recovered,'ownerId')&&(recovered.ownerId||'')!==(initial.ownerId||''))fields.ownerIds=recovered.ownerId?[recovered.ownerId]:[];notice='Unsaved draft restored.';}}
    catch {error='The local draft could not be recovered.';}
    paint();
    host.querySelector('form[data-dda-form="activity"] [name="title"]')?.focus();
  }
  function defaultPerson(preferred) {
    const people=snapshot?.directory.people||[];
    if(preferred&&people.some(person=>person.id===preferred))return preferred;
    if(filters.personId&&people.some(person=>person.id===filters.personId))return filters.personId;
    return scopePeople(snapshot.directory,filters.departmentId)[0]?.id||people[0]?.id||'';
  }
  function openNewTask(personId) {
    if(!snapshot)return;
    const target=defaultPerson(personId);
    if(!target){error='No personnel available. Assign employees in Employee Setup first.';paint();return;}
    openEditor({personId:target,date:filters.date||today,activityId:''},emptyFields());
  }
  function readFields(form) {
    const data=Object.fromEntries(new FormData(form));
    const values={title:data.title??'',details:data.details??'',status:data.status??'Pending',categoryId:data.categoryId??''};
    if(snapshot.taskManagementEnabled){
      if(snapshot.multiTaskOwnersEnabled)values.ownerIds=new FormData(form).getAll('ownerIds').map(String).sort();
      else values.ownerId=data.ownerId||'';
      values.dueDate=data.dueDate||'';
    }
    return values;
  }
  function captureDraft(form) {
    fields=readFields(form);
    try {controller.storeDraft(editor,fields);}
    catch {error='Local draft could not be stored. Keep this screen open until saved.';messages();}
  }
  // A new task's owner or date can change before saving; its draft follows it.
  function moveNewTaskScope(form) {
    const data=Object.fromEntries(new FormData(form));
    const next={personId:data.personId||editor.personId,date:data.date||'',activityId:''};
    if(!/^\d{4}-\d{2}-\d{2}$/.test(next.date))return;
    const previous=editor;
    fields=readFields(form);
    editor=next;
    let restored=null;
    try {restored=controller.recoverDraft(next);} catch {restored=null;}
    if(restored&&!fields.title.trim()&&!fields.details.trim()){fields={...fields,...restored};notice='Unsaved draft restored.';paint();return;}
    try {controller.discardDraft(previous);controller.storeDraft(editor,fields);} catch {/* draft storage is best effort while composing */}
  }
  // Each control owns one filter; changes merge into the current filter state.
  function applyFilters(data) {
    const next={...filters};
    for(const key of ['date','departmentId','personId','status','categoryId','query','ownerId','deadline'])if(key in data)next[key]=String(data[key]??'');
    if(next.personId&&!scopePeople(snapshot.directory,next.departmentId).some(person=>person.id===next.personId))next.personId='';
    filters=next;
    paint();
  }
  let searchTimer=null;
  function cancelSearchTimer(){clearTimeout(searchTimer);searchTimer=null;}
  function onInput(event) {
    if(event.target.name==='query'&&event.target.closest('form[data-dda-form="directory"]')){
      cancelSearchTimer();
      const value=event.target.value;
      searchTimer=setTimeout(()=>{searchTimer=null;if(!disposed&&!busy&&snapshot&&directoryFilters.query!==value){directoryFilters={...directoryFilters,query:value};paint();}},220);
      return;
    }
    if(event.target.name==='query'&&event.target.closest('form[data-dda-form="search"]')){
      cancelSearchTimer();
      const value=event.target.value;
      searchTimer=setTimeout(()=>{searchTimer=null;if(!disposed&&!busy&&snapshot&&filters.query!==value)applyFilters({query:value});},220);
      return;
    }
    const form=event.target.closest('form[data-dda-form="activity"]');
    if(form&&editor&&!busy&&['title','details'].includes(event.target.name))captureDraft(form);
  }
  function onSubmit(event) {
    const form=event.target.closest('form[data-dda-form]');
    if(!form||!host.contains(form))return;
    event.preventDefault();
    if(busy)return;
    const data=Object.fromEntries(new FormData(form));
    const kind=form.dataset.ddaForm;
    if(kind==='filters'){applyFilters(data);return;}
    if(kind==='search'){cancelSearchTimer();applyFilters({query:data.query||''});return;}
    if(kind==='directory'){cancelSearchTimer();directoryFilters={...directoryFilters,query:data.query||''};paint();return;}
    if(kind==='directory-scope')return;
    if(kind==='new'){openNewTask('');return;}
    if(kind==='activity'&&editor){
      if(!editor.activityId)moveNewTaskScope(form);
      captureDraft(form);
      const input={...fields,personId:editor.personId,date:editor.date},id=editor.activityId;
      void run(async()=>{const result=await controller.save(input,id);snapshot=result.snapshot;editor=null;fields=emptyFields();notice=result.draftWarning||'Task saved.';});
    }
    if(kind==='category')void run(async()=>{const result=await controller.saveCategory({name:data.name},data.id);snapshot=result.snapshot;setupEditor=null;notice='Category saved.';});
    if(kind==='department')void run(async()=>{const result=await controller.saveDepartment(data,data.id);snapshot=result.snapshot;setupEditor=null;notice=result.draftWarning||'Department saved.';});
    if(kind==='person')void run(async()=>{const result=await controller.savePerson({...data,isHead:data.isHead==='on'});snapshot=result.snapshot;setupEditor=null;notice=result.draftWarning||'Personnel saved.';});
  }
  function quickStatus(target) {
    const record=snapshot?.records.find(row=>row.id===target.dataset.id);
    const status=target.value;
    if(!record||record.status===status||busy||editor?.activityId===record.id){if(record)target.value=record.status;return;}
    void run(async()=>{
      const result=await controller.save({personId:record.personId,date:record.date,title:record.title,details:record.details,status,categoryId:record.categoryId||''},record.id);
      snapshot=result.snapshot;notice='Status updated to '+status+'.';
    });
  }
  function onChange(event) {
    if(event.target.matches?.('[data-dda-quick-status]')){quickStatus(event.target);return;}
    if(event.target.name==='date'&&event.target.closest('.dda-date-nav')){if(!busy&&snapshot)applyFilters({date:event.target.value});return;}
    const form=event.target.closest('form[data-dda-form]');
    if(!form||!snapshot)return;
    const kind=form.dataset.ddaForm;
    if(kind==='search')return;
    if(kind==='filters'){if(!busy&&event.target.name)applyFilters({[event.target.name]:event.target.value});return;}
    if(kind==='activity'){
      if(editor&&!busy&&!editor.activityId&&['personId','date'].includes(event.target.name))moveNewTaskScope(form);
      else if(editor&&!busy){
        captureDraft(form);
        if(event.target.name==='ownerIds'){
          const summary=form.querySelector('[data-dda-owner-summary]');
          if(summary)summary.textContent=fields.ownerIds?.length?ownerNames(snapshot.directory.people,fields.ownerIds):'Same as reporting employee';
        }
      }
      return;
    }
    if(kind==='directory-scope'){if(!busy){directoryFilters={...directoryFilters,departmentId:event.target.value};paint();}return;}
    // A new department means a new supervisor scope: start unchecked.
    if(kind==='person'&&event.target.name==='departmentId'&&form.elements.isHead)form.elements.isHead.checked=false;
  }
  function onClick(event) {
    const button=event.target.closest('[data-dda-action]');
    if(!button||!host.contains(button)||busy)return;
    const action=button.dataset.ddaAction;
    const record=snapshot?.records.find(row=>row.id===button.dataset.id);
    const knownDepartment=id=>id===''||snapshot?.directory.departments.some(row=>row.id===id);
    if(action==='view'){selectLocalView(button.dataset.view);return;}
    if(action==='goto-view'){selectLocalView(button.dataset.target);return;}
    if(action==='organization-view'||action==='org-jump'){switchOrganizationView(button.dataset.orgView);return;}
    if(action==='setup-edit'&&snapshot&&['person','department','category'].includes(button.dataset.kind)){editor=null;setupEditor={kind:button.dataset.kind,id:button.dataset.id||''};error='';paint();host.querySelector('dialog[data-dda-modal] input:not([type=hidden]):not([readonly])')?.focus();return;}
    if(action==='clear-filters'){
      cancelSearchTimer();
      filters={...filters,departmentId:'',personId:'',status:'',categoryId:'',query:'',ownerId:'',deadline:''};
      paint();return;
    }
    if(action==='refresh')void run(async()=>{notice='Tasks refreshed.';acceptLoaded(await controller.load());});
    else if(action==='department'&&snapshot&&knownDepartment(button.dataset.id)){filters={...filters,departmentId:button.dataset.id,personId:''};paint();}
    else if(action==='status-filter'&&snapshot){const status=button.dataset.status||'';filters={...filters,status:filters.status===status?'':status};paint();}
    else if(action==='date-shift'&&snapshot){filters={...filters,date:addDays(filters.date||today,Number(button.dataset.days)||0)};paint();}
    else if(action==='date-set'&&snapshot){filters={...filters,date:button.dataset.date||''};paint();}
    else if(action==='group'&&['person','status'].includes(button.dataset.group)){groupBy=button.dataset.group;paint();}
    else if(action==='new-task')openNewTask(button.dataset.person||'');
    else if(action==='team'&&snapshot?.directory.departments.some(row=>row.id===button.dataset.id)){filters={...filters,departmentId:button.dataset.id,personId:''};paint();}
    else if(action==='open-tasks'&&snapshot?.directory.departments.some(row=>row.id===button.dataset.id)){filters={...filters,departmentId:button.dataset.id,personId:''};selectLocalView('activities');paint();}
    else if(action==='edit'&&record)openEditor({personId:record.personId,date:record.date,activityId:record.id},{title:record.title,details:record.details,status:record.status,categoryId:record.categoryId||'',...(snapshot.taskManagementEnabled?{ownerId:record.ownerId||'',dueDate:record.dueDate||'',...(snapshot.multiTaskOwnersEnabled?{ownerIds:explicitTaskOwnerIds(record)}:{})}:{})});
    else if(action==='close-editor')closeEditor();
    else if(action==='discard'&&editor){try{controller.discardDraft(editor);editor=null;fields=emptyFields();notice='Draft discarded.';}catch{error='Draft could not be discarded.';}paint();}
    else if(action==='delete'&&record&&confirmDelete(record))void run(async()=>{const result=await controller.remove(record.id);snapshot=result.snapshot;if(editor?.activityId===record.id){editor=null;fields=emptyFields();}notice='Task deleted.';});
  }
  host.addEventListener('input',onInput);
  host.addEventListener('change',onChange);
  host.addEventListener('submit',onSubmit);
  host.addEventListener('click',onClick);
  async function refreshQuiet(canApply=()=>true){
    const revision=paintRevision,activeView=view;
    const current=()=>{
      const doc=host.ownerDocument;
      const focus=doc?.activeElement;
      return !disposed&&host.isConnected&&!!snapshot&&!busy&&!editor&&!setupEditor&&searchTimer===null&&!controller.requiresReload&&
        ['activities','insights'].includes(view)&&view===activeView&&revision===paintRevision&&
        doc.visibilityState!=='hidden'&&doc.defaultView?.navigator.onLine!==false&&!(focus&&host.contains(focus))&&canApply();
    };
    if(!current())return false;
    // Controller calls this synchronously after its final scope check, so
    // its accepted snapshot and the presentation cannot diverge on a late wake.
    return (await controller.refreshQuiet(current,result=>{
    if(result.state==='manual'){
      notice='This workspace exceeds the background refresh budget. Use Refresh for the complete task register.';
      messages();
      return false;
    }
    if(result.state==='denied'){
      snapshot=null;notice='';error='Current WorkTracer access is unavailable. Reopen the application or refresh your signed access.';
      paint();return false;
    }
    if(result.state!=='changed')return false;
    // Preserve scroll containers and the existing filter/grouping state while
    // applying the complete changed result. No controls are focused/editing.
    const positions=[...host.querySelectorAll('.dda-rail,.dda-rail-list,.dda-insight-table-scroll')].map(node=>({top:node.scrollTop,left:node.scrollLeft}));
    snapshot=result.snapshot;
    paint();
    host.querySelectorAll('.dda-rail,.dda-rail-list,.dda-insight-table-scroll').forEach((node,i)=>{if(positions[i]){node.scrollTop=positions[i].top;node.scrollLeft=positions[i].left;}});
    return true;
    }))??false;
  }
  const ready=run(async()=>{acceptLoaded(await controller.load());});
  return {refreshQuiet,ready,setView:switchView,currentView:()=>view,dispose(){disposed=true;cancelSearchTimer();host.removeEventListener('input',onInput);host.removeEventListener('change',onChange);host.removeEventListener('submit',onSubmit);host.removeEventListener('click',onClick);controller.dispose();host.replaceChildren();}};
}
