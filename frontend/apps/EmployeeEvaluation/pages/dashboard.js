import {EMPLOYEE_EVALUATION_NAV,isEmployeeEvaluationView} from '../../../employee-evaluation-route.js';
import {organizationLabel,organizationMatches,organizationOptions} from '../domain/organization.js';
import {visibleSupervisors,visibleTeam,latestCompleted,currentPeriodCompleted,matchesEvaluationStatus,evaluationPeriodActions} from '../domain/reference-views.js';
import {oiIcon} from '../../../order-intake-icons.js';
import {avatarImageMarkup} from '../../../profile-avatar.js';
import {showEvaluationReport,showLeadershipCriteria} from './evaluation-report.js';
import {showDepartmentAssignment} from './department-assignment.js';
import {departmentFilterValue,departmentFilterId,departmentKey,departmentLabel,directoryMetrics,employeeHistory,filterEmployees,initials} from '../domain/directory.js';
import {showPersonnelEditor} from './personnel-editor.js';
import {showEmployeeEditor} from './employee-editor.js?v=directory-footer-01-cp-ws-dir-07';
import {employeeWriteMessage} from '../domain/employee-profile.js';
import {showEvaluationConfiguration} from './configuration.js';
import {staffCatalogStatus} from '../domain/readiness.js';
import {describeStoredEvaluation} from '../domain/historical-scoring.js';
import {readPeriodSettings} from '../domain/period-settings.js';
import {showEvaluationEditor} from './evaluation-editor.js';
import {CATALOG_VERSION} from '../domain/criteria.js';
import {activeCatalogVersion,NEXT_CATALOG_VERSION,frameworkLabel,getVersionedCriteria} from '../domain/versioned-criteria-candidate.js';
import {historicalAverage,performanceGroups,periodCompletion,individualTrends} from '../domain/historical-scoring.js';
import {hasIndividualReport,individualReport,rosterReport} from '../domain/reporting.js';
import {showAnalytics} from './analytics.js';
import {showEvaluationManual} from './manual.js';
import {historyOptions,filterHistory} from '../domain/history.js';
import {addEvaluationNotice,shouldRefreshEvaluation,evaluationSnapshotChanges} from '../domain/notices.js';
const PAGE_SIZE=24;
export function mountEmployeeEvaluation(container,repository,{loadAvatarReferences=async()=>new Map(),hydrateAvatars=()=>{},onNavigation,readView}={}){
  const doc=container.ownerDocument;
  const root=doc.createElement('section');
  root.className='ee-app';
  // Static markup only. All employee values are inserted with textContent.
  root.innerHTML='<header class="ee-header"><div><h1>Employee Evaluations</h1></div><div class="ee-editor-actions"><button type="button" data-ee-period-shortcut hidden>Eval Period</button><button type="button" data-ee-departments-shortcut hidden>Departments</button><button type="button" data-ee-personnel hidden>Personnel &amp; departments</button><button type="button" data-ee-add hidden>Add employee</button><button type="button" data-ee-manual>Manual</button><button type="button" data-ee-refresh>Refresh</button></div></header><p role="status" data-ee-status></p><p aria-live="polite" data-ee-sync-status></p><p aria-live="polite" data-ee-write-status></p><nav class="ee-editor-actions" data-ee-tabs hidden aria-label="Employee Evaluation views"><button type="button" data-ee-tab-directory aria-pressed="true">Employee Directory</button><button type="button" data-ee-tab-configuration aria-pressed="false">Configuration</button><button type="button" data-ee-analytics-tab hidden>HR Analytics</button><button type="button" data-ee-gm hidden>GM</button><button type="button" data-ee-supervisor hidden>Supervisor</button></nav><div data-ee-body hidden><dialog class="ee-panel ee-modal" data-ee-editor aria-label="Employee Evaluation dialog" hidden></dialog><details class="ee-panel" data-ee-notices><summary>Recent activity and notices</summary><div data-ee-notice-list></div></details><section data-ee-reference hidden></section><div data-ee-directory><div class="ee-metrics" data-ee-metrics></div><section class="ee-panel" data-ee-period></section><section class="ee-panel" data-ee-departments></section><section class="ee-panel" data-ee-organization hidden></section><section class="ee-panel" data-ee-own hidden></section><div class="ee-filters"><label>Search employees<input type="search" data-ee-search placeholder="Name, directory identifier or position"></label><label>Department<select data-ee-department><option value="">All departments</option></select></label><label data-ee-org-team-label hidden>Organizational team<select data-ee-org-team></select></label><label data-ee-org-department-label hidden>Organizational department<select data-ee-org-department></select></label><label data-ee-assessment-label hidden>Assessment framework<select data-ee-assessment aria-label="Filter assessment framework"></select></label><label data-ee-status-filter hidden>Directory status<select data-ee-filter-status><option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All records</option></select></label></div><div class="ee-status-tabs" data-ee-team-status hidden aria-label="Team evaluation status"></div><p data-ee-count></p><button type="button" data-ee-export-roster hidden>Export selected roster PDF</button><div class="ee-grid" data-ee-grid></div><nav class="ee-pages" aria-label="Employee directory pages"><button type="button" data-ee-prev>Previous</button><span data-ee-page></span><button type="button" data-ee-next>Next</button></nav></div><section data-ee-configuration hidden></section><section data-ee-analytics hidden></section></div>';
  container.replaceChildren(root);
  const find=key=>root.querySelector('[data-ee-'+key+']');
  const add=(parent,tag,value,className='')=>{
    const node=doc.createElement(tag);node.textContent=String(value??'');node.className=className;parent.append(node);return node;
  };
  let snapshot=null,disposed=false,serial=0,page=0,saving=false,editorSerial=0,selectedView='directory',teamId=null,teamStatus='all';
  let notices=[],noticeScope='',lastActivity=Date.now(),exportsInProgress=0,syncing=false,initialView=true;
  function renderNotices(){
    const area=find('notice-list');area.replaceChildren();
    add(area,'h2','Current-session notices');
    if(!notices.length)add(area,'p','No operations recorded in this session.');
    const date=value=>new Date(value).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' (UTC+8)';
    for(const notice of notices){
      const row=add(area,'div','','ee-history');
      add(row,'strong',notice.confirmed?'Confirmed':'Needs attention');
      add(row,'p',notice.message);
      add(row,'p',date(notice.at)+(notice.actor?' · '+notice.actor:'')+(notice.reference?' · Record '+notice.reference:''));
    }
    if(snapshot?.scope==='management'){
      add(area,'h2','Persisted evaluation activity');
      if(!snapshot.activity?.length)add(area,'p','No persisted activity available.');
      for(const event of snapshot.activity||[]){
        const row=add(area,'div','','ee-history');
        add(row,'strong',event.action+' · '+event.entity);add(row,'p',event.summary);
        add(row,'p',date(event.createdAt)+(event.reference?' · Record '+event.reference:''));
      }
    }
  }
  function publishNotice(message,confirmed,reference=''){
    if(disposed)return;
    find('write-status').textContent=message;
    notices=addEvaluationNotice(notices,{message,confirmed,reference,actor:snapshot?.actor?.name||''});
    if(snapshot)renderNotices();
  }
  async function exportReport(button,build){
    const source=snapshot,request=serial;
    const isCurrent=()=>!disposed&&!saving&&snapshot===source&&serial===request&&repository.isSnapshotCurrent(source);
    if(!source||!isCurrent())return;
    button.disabled=true;exportsInProgress++;
    try{
      const report=build(source);
      const {downloadEvaluationReport}=await import('../services/report-pdf.js');
      await downloadEvaluationReport(report,isCurrent);
      if(isCurrent())publishNotice('PDF report generated.',true);
    }catch(error){if(isCurrent())publishNotice(error.message||'PDF export failed.',false);}
    finally{exportsInProgress--;if(button.isConnected)button.disabled=false;}
  }
  function showModal(){
    const panel=find('editor');panel.hidden=false;
    if(!panel.open)panel.showModal();
  }
  function closeEditor(){
    editorSerial++;const panel=find('editor');
    if(panel.open)panel.close();
    panel.replaceChildren();panel.hidden=true;
  }
  find('editor').addEventListener('cancel',event=>{event.preventDefault();if(!saving)closeEditor();});
  let avatarSource=null,avatarReferences=null;
  function avatar(parent,employee){
    const node=add(parent,'span',initials(employee.name),'ee-avatar');node.setAttribute('aria-hidden','true');
    node.dataset.eeAvatarEmployee=employee.id;
    return node;
  }
  async function refreshAvatars(){
    const source=snapshot;
    if(!source||disposed)return;
    if(avatarSource!==source){
      avatarSource=source;avatarReferences=Promise.resolve().then(()=>loadAvatarReferences(source)).catch(()=>new Map());
    }
    const references=await avatarReferences;
    if(disposed||saving||snapshot!==source||!repository.isSnapshotCurrent(source))return;
    for(const node of root.querySelectorAll('[data-ee-avatar-employee]:not([data-ee-avatar-ready])')){
      const reference=references.get(node.dataset.eeAvatarEmployee);
      if(!reference)continue;
      node.innerHTML=avatarImageMarkup(node.textContent,reference);
      node.dataset.eeAvatarReady='true';
      void hydrateAvatars(node);
    }
  }
  // Department tones are presentation only; exact recorded department keys still drive filters.
  function departmentTone(value){
    const key=departmentKey(value);
    return ({'Finance and Accounting':'finance','Finance & Accounting':'finance','HR and Administration':'admin','Human Resources (HR)':'admin','General Administration':'admin','General Administrator (CEO)':'admin','Materials and Logistics':'logistics','Materials & Logistics':'logistics','Sales and Marketing':'sales','Sales & Marketing':'sales','Information Technology':'it'})[key]||key||'unassigned';
  }
  function openPeriodDialog(){
    if(saving||snapshot?.scope!=='management')return;
    closeEditor();showEvaluationConfiguration(find('editor'),snapshot,savePeriod,{onClose:closeEditor,periodOnly:true});
    showModal();
  }
  async function openDepartments(){
    if(saving||snapshot?.scope!=='management'||typeof repository.loadPersonnel!=='function')return;
    closeEditor();const request=editorSerial,panel=find('editor');panel.textContent='Loading departments…';showModal();
    const current=()=>!disposed&&request===editorSerial&&panel.isConnected;
    try{
      const directory=await repository.loadPersonnel();
      if(!current())return;
      showDepartmentAssignment(panel,snapshot,directory,{onClose:closeEditor,onSave:async changes=>{
        if(saving||!current())return;
        setPersonnelBusy(true);let confirmed=0,problem=null;
        try{
          for(const change of changes){
            const fresh=await repository.load();
            if(fresh.scope!=='management'||fresh.actor.id!==snapshot.actor.id)throw Error('Account changed. Refresh before retrying.');
            const employee=fresh.employees.find(row=>row.id===change.id);
            if(!employee||employee.revision!==change.revision)throw Error('Employee changed since selection. Refresh and review remaining assignments.');
            await repository.loadPersonnel();
            const saved=await repository.assignDepartment(change.id,change.departmentId);
            const persisted=(await repository.load()).employees.find(row=>row.id===change.id);
            if(!persisted||persisted.revision!==saved.revision||persisted.dda_department_id!==change.departmentId)throw Error('Assignment could not be confirmed. Refresh before retrying.');
            confirmed++;
          }
        }catch(error){problem=error;}
        finally{if(!disposed){const loaded=await refresh();setPersonnelBusy(false);publishNotice(confirmed+' of '+changes.length+' department assignments confirmed.'+(problem?' '+employeeWriteMessage(problem):'')+(!loaded?' Refresh required.':''),loaded&&!problem&&confirmed===changes.length);}}
      }});
    }catch{if(current()){panel.textContent='Department assignments unavailable. Refresh and retry.';const close=add(panel,'button','Close');close.type='button';close.addEventListener('click',closeEditor);}}
  }
  function openEditor(employee=null){
    if(saving||snapshot?.scope!=='management')return;
    closeEditor();find('write-status').textContent='';showEmployeeEditor(find('editor'),snapshot,employee,saveEmployee,closeEditor);showModal();
  }
  async function saveEmployee(employee,values){
    if(saving||disposed)return;
    saving=true;find('refresh').disabled=true;find('add').disabled=true;
    let saved=null,error=null;
    try{saved=await repository.save(employee,values);}catch(cause){error=cause;}
    if(disposed)return;
    closeEditor();const loaded=await refresh();if(disposed)return;
    const persisted=loaded&&saved&&snapshot.employees.find(row=>row.id===saved.id);
    const matches=persisted&&persisted.revision===saved.revision&&['name','job_title','department','supervisor_id','active','employee_code','email','role'].every(key=>(persisted[key]??null)===(saved[key]??null));
    publishNotice(saved?(matches?'Employee saved. Directory refreshed.':loaded?'Save returned successfully, but the refreshed record differs or is unavailable. Review before editing again.':'Save returned successfully; directory reload failed. Refresh before editing.'):
      employeeWriteMessage(error)+(loaded?' Directory refreshed.':' Directory reload failed; refresh before retrying.'),!!matches,saved?.id||employee?.id);
    saving=false;find('add').disabled=false;find('refresh').disabled=false;
  }

  async function savePeriod(fields) {
    if (saving || disposed || snapshot?.scope !== 'management') throw Error('Refresh the management view before saving.');
    saving = true;
    for (const key of ['refresh','add','personnel']) find(key).disabled = true;
    let saved = null, error = null, loaded = false;
    try {
      try {saved = await repository.savePeriodSettings(fields);} catch (cause) {error = cause;}
      if (disposed) return;
      loaded = await refresh();
      if (disposed) return;
      let confirmed = false;
      if (loaded && saved && snapshot?.settings) {
        try {
          const persisted = readPeriodSettings(snapshot.settings);
          const expected = readPeriodSettings(saved);
          confirmed = ['revision','activePeriod','evaluationWindow','windowOpenDate',
            'windowCloseDate','gracePeriodDays'].every(key=>persisted[key]===expected[key]);
        } catch {confirmed = false;}
      }
      publishNotice(error ?
        employeeWriteMessage(error) + (loaded ? ' Period refreshed; review current values.' : ' Refresh before retrying.') :
        confirmed ? 'Evaluation period saved and confirmed after refresh.' :
        'Period update not confirmed. Refresh and inspect current values before retrying.',confirmed,saved?.active_period);
      if (error) throw error;
    } finally {
      saving = false;
      if (!disposed) for (const key of ['refresh','add','personnel']) find(key).disabled = false;
    }
  }
  function publishNavigation(historyMode){
    onNavigation?.({selected:selectedView,management:snapshot?.scope==='management'},historyMode);
  }
  function selectView(next,{fromRoute=false}={}){
    if(!snapshot)return null; // Let the signed snapshot decide a cold direct link.
    if(!isEmployeeEvaluationView(next)||saving||disposed||
       (next!=='directory'&&snapshot.scope!=='management'))return false;
    if(next===selectedView)return true;
    if(fromRoute&&find('editor').open)return false;
    selectedView=next;teamId=null;closeEditor();
    showView(fromRoute?'replace':'push');
    return true;
  }
  function showView(historyMode='replace') {
    const management = snapshot?.scope === 'management';
    if (!management) {selectedView = 'directory';teamId=null;}
    root.dataset.eeView=management?selectedView:snapshot?.scope==='team'?'own-team':'personal';
    const config = management && selectedView === 'configuration';
    const analytics = management && selectedView === 'analytics';
    const special = selectedView==='gm'||selectedView==='supervisor';
    find('tabs').hidden = !management||special;
    find('gm').hidden = !management;
    find('supervisor').hidden = !management;
    find('directory').hidden = config||special||analytics;
    find('analytics-tab').hidden=!management;
    find('analytics').hidden=!analytics;
    if(analytics)showAnalytics(find('analytics'),snapshot);
    find('reference').hidden = !special;
    if(special)renderReferenceView();
    find('configuration').hidden = !config;
    find('tab-directory').setAttribute('aria-pressed', String(!config&&!special&&!analytics));
    for(const key of ['gm','supervisor'])find(key).setAttribute('aria-pressed',String(selectedView===key));
    find('tab-configuration').setAttribute('aria-pressed', String(config));
    find('analytics-tab').setAttribute('aria-pressed',String(analytics));
    if (config) showEvaluationConfiguration(find('configuration'), snapshot, savePeriod);
    publishNavigation(historyMode);
  }
  function addStatusFilters(parent,selected,onChange){
    const controls=add(parent,'div','','ee-status-tabs');
    controls.setAttribute('role','group');controls.setAttribute('aria-label','Evaluation status');
    for(const [value,label] of [['all','All'],['pending','Pending'],['evaluated','Evaluated']]){
      const button=add(controls,'button',label);button.type='button';
      button.setAttribute('aria-pressed',String(value===selected));
      button.addEventListener('click',()=>{
        for(const item of controls.children)item.setAttribute('aria-pressed',String(item===button));
        onChange(value);
      });
    }
  }
  function setOrganizationOptions(select,options,allLabel){
    const previous=select.value;select.replaceChildren();
    const all=add(select,'option',allLabel);all.value='';
    for(const row of options){const item=add(select,'option',row.label+' ('+row.count+')');item.value=row.value;}
    if([...select.options].some(option=>option.value===previous))select.value=previous;
  }
  function organizationSelectors(parent,rows,draw){
    const options=organizationOptions(rows),controls={};
    for(const [key,items,label,all] of [['team',options.teams,'Organizational team','All organizational teams'],['department',options.departments,'Organizational department','All organizational departments']]){
      if(!items.length)continue;
      const select=add(add(parent,'label',label),'select');
      select.setAttribute('aria-label',label);
      setOrganizationOptions(select,items,all);select.addEventListener('change',draw);controls[key]=select;
    }
    return controls;
  }
  // Presentation only: all team membership and evaluation actions use the authorized snapshot.
  function renderReferenceMetrics(parent,rows,framework,label){
    parent.replaceChildren();
    const results=rows.map(row=>currentPeriodCompleted(snapshot,row.id,framework)).filter(Boolean);
    const versions=new Set(results.map(result=>result.score.criteriaVersion));
    const average=results.length&&versions.size===1?(results.reduce((sum,result)=>sum+result.score.score,0)/results.length).toFixed(2):'—';
    for(const [title,value] of [[label,rows.length],['Evaluated',results.length],['Pending',rows.length-results.length],['Avg score',average]]){
      const metric=add(parent,'div','','ee-metric');add(metric,'span',title);add(metric,'strong',value);
    }
  }
  function renderReferenceView(){
    const area=find('reference');area.replaceChildren();
    if(snapshot?.scope!=='management')return;
    const gm=selectedView==='gm';
    const supervisors=visibleSupervisors(snapshot);
    const selected=gm?null:supervisors.find(row=>row.id===teamId);
    if(!gm&&!selected)teamId=null;
    area.dataset.eeReferenceMode=gm?'gm':selected?'team':'selector';
    const header=add(area,'header','','ee-reference-header');
    const heading=add(header,'div','');
    add(heading,'h1',gm?'GM Dashboard':'Supervisor View');
    if(selected){
      const identity=add(heading,'div','','ee-person');
      avatar(identity,selected);
      add(identity,'strong',selected.name);
      add(identity,'span',visibleTeam(snapshot,selected.id).length+' team members','ee-reference-count');
    }else add(heading,'p',gm?'Evaluate supervisors and team leaders across departments':'Select a supervisor to view and evaluate their team');
    const actions=add(header,'div','','ee-editor-actions');
    if(selected){
      const switchButton=add(actions,'button','Switch');switchButton.type='button';
      switchButton.addEventListener('click',()=>{if(!saving){closeEditor();teamId=null;renderReferenceView();}});
    }
    const back=add(actions,'button','Back');back.type='button';
    back.addEventListener('click',()=>{if(saving)return;closeEditor();if(!gm&&teamId){teamId=null;renderReferenceView();}else selectView('directory');});
    const rows=gm?supervisors:selected?visibleTeam(snapshot,selected.id):supervisors;
    if(gm||selected){
      const metrics=add(area,'div','','ee-metrics ee-reference-metrics');
      renderReferenceMetrics(metrics,rows,gm?'leadership-v3':'staff-v3',gm?'Supervisors':'Team');
    }
    const content=!gm&&!selected?add(area,'section','','ee-panel ee-supervisor-selector'):area;
    if(content!==area)add(content,'h2','Select Supervisor');
    const tools=add(content,'div','','ee-reference-toolbar');
    const search=add(tools,'input','');search.type='search';search.placeholder=gm||!selected?'Search supervisors…':'Search team…';search.setAttribute('aria-label',search.placeholder);
    let status='all';
    if(selected)addStatusFilters(tools,status,value=>{status=value;draw();});
    const exportButton=gm||selected?add(actions,'button','Export selected roster PDF'):null;
    if(exportButton)exportButton.type='button';
    const grid=add(content,'div','','ee-grid');
    const advanced=add(tools,'details','','ee-reference-filter');add(advanced,'summary','Filters');
    const org=organizationSelectors(advanced,rows,()=>draw());
    advanced.hidden=!org.team&&!org.department;
    function draw(){
      grid.replaceChildren();
      const matching=rows.filter(row=>[row.name,departmentLabel(row.department),organizationLabel(row)].some(value=>value.toLowerCase().includes(search.value.trim().toLowerCase()))&&
        organizationMatches(row,org.team?.value,org.department?.value)&&(!selected||matchesEvaluationStatus(snapshot,row.id,'staff-v3',status)));
      if(exportButton){
        exportButton.disabled=!matching.length;
        exportButton.onclick=()=>void exportReport(exportButton,source=>rosterReport(source,matching.map(row=>row.id),gm?'leadership-v3':'staff-v3',{title:gm?'GM leadership roster report':'Supervisor team report',supervisorId:gm?null:selected.id}));
      }
      if(!matching.length)add(grid,'p','No matching '+(selected?'team members.':'supervisors.'));
      for(const employee of matching){
        if(gm||selected){renderEmployeeCard(grid,employee,gm?'leadership-v3':'staff-v3');continue;}
        const card=add(grid,'article','','ee-card ee-supervisor-card');card.dataset.department=departmentTone(employee.department);
        const open=add(card,'button','','ee-supervisor-select');open.type='button';open.setAttribute('aria-label','View team of '+employee.name);
        avatar(open,employee);
        add(open,'strong',employee.name);add(open,'span',departmentLabel(employee.department),'ee-department-chip');
        const team=visibleTeam(snapshot,employee.id);
        add(open,'span',team.length+' team members','ee-reference-count');
        open.addEventListener('click',()=>{if(!saving){closeEditor();teamId=employee.id;renderReferenceView();}});
        const pdf=add(card,'button','PDF Report','ee-supervisor-pdf');pdf.type='button';pdf.disabled=!team.length;
        pdf.setAttribute('aria-label','PDF Report for '+employee.name);
        pdf.addEventListener('click',()=>void exportReport(pdf,source=>rosterReport(source,team.map(row=>row.id),'staff-v3',{title:'Supervisor team report',supervisorId:employee.id})));
      }
      refreshAvatars();
    }
    search.addEventListener('input',draw);draw();
  }
  function setPersonnelBusy(value){
    saving=value;
    for(const key of ['refresh','add','personnel'])find(key).disabled=value;
  }
  async function openPersonnel(){
    if(saving||snapshot?.scope!=='management')return;
    closeEditor();const request=editorSerial;
    const panel=find('editor');panel.textContent='Loading verified personnel…';showModal();
    const current=()=>!disposed&&request===editorSerial&&panel.isConnected;
    try{
      const directory=await repository.loadPersonnel();
      if(!current())return;
      showPersonnelEditor(panel,directory,snapshot.employees,repository,{
        isCurrent:current,onBusy:setPersonnelBusy,onClose:closeEditor,
        onEmployeeChange:async(saved,error)=>{
          const loaded=await refresh();if(disposed)return;
          const persisted=loaded&&saved&&snapshot.employees.find(row=>row.id===saved.id);
          let confirmed=Boolean(persisted&&persisted.revision===saved.revision&&
            ['employee_code','name','email','role','active','department','dda_department_id','supervisor_id'].every(key=>(persisted[key]??null)===(saved[key]??null)));
          if(confirmed&&saved.linked===true){
            try{const fresh=await repository.loadPersonnel();confirmed=fresh.employees.some(row=>row.id===saved.id&&row.linked);}
            catch{confirmed=false;}
          }
          publishNotice(error?employeeWriteMessage(error)+(loaded?' Directory refreshed.':' Refresh required.'):
            confirmed?'Employee change saved and confirmed.':'Employee change returned; refresh and verify before retrying.',confirmed,saved?.id);
        },
        onBatchChange:async(result,error)=>{
          const loaded=await refresh();if(disposed)return;
          const message=error?'Personnel import could not be confirmed. Refresh and reconcile.':
            result.confirmed+' of '+result.eligible+' eligible personnel enrollments confirmed. '+result.skipped+' file rows excluded.'+
            (result.confirmed!==result.eligible?' Review the stopped batch before retrying.':'');
          publishNotice(message,!!(loaded&&!error&&result.confirmed===result.eligible));
          if(loaded&&result&&snapshot.scope==='management'){
            const receipt=find('editor');showModal();
            add(receipt,'h2','Personnel import results');
            add(receipt,'p',message);
            for(const row of result.receipts)add(receipt,'p',(row.name?row.name+' · ':'')+row.personId+' · '+row.status+(row.employeeId?' · Employee '+row.employeeId:''));
            const close=add(receipt,'button','Close');close.type='button';close.addEventListener('click',closeEditor);
          }
        },
        onDepartmentChange:async(saved,error)=>{
          const loaded=await refresh();if(disposed)return;
          let confirmed=false;
          if(loaded&&saved){
            try{const fresh=await repository.loadPersonnel();confirmed=fresh.departments.some(row=>row.id===saved.id&&row.name===saved.name&&(row.parentId??null)===saved.parentId&&(row.short??'')===saved.short);}
            catch{}
          }
          publishNotice(error?'Department change not confirmed. Reopen Departments to reconcile the previous request.':
            confirmed?'Shared department saved and confirmed.':'Department change returned; verify the shared catalog before retrying.',confirmed,saved?.id);
        }
      });
    }catch{
      if(!current())return;
      panel.textContent='Verified personnel and department controls are unavailable. The existing directory remains usable.';
      const close=add(panel,'button','Close');close.type='button';close.addEventListener('click',closeEditor);
    }
  }

  async function evaluationMutation(operation){
    if(saving||disposed)return;
    setPersonnelBusy(true);
    let saved=null,error=null;
    try{
      try{saved=await operation();}catch(cause){error=cause;}
      if(disposed)return;
      const loaded=await refresh();
      if(disposed)return;
      const persisted=loaded&&saved&&snapshot.evaluations.find(row=>row.id===saved.id);
      const confirmed=persisted&&persisted.revision===saved.revision&&persisted.status===saved.status&&
        Number(persisted.overall_score)===Number(saved.overall_score)&&persisted.framework_key===saved.framework_key&&persisted.criteria_version===saved.criteria_version;
      publishNotice(error?employeeWriteMessage(error)+' Refresh before retrying.':
        confirmed?'Evaluation saved and confirmed after refresh.':'Evaluation change not confirmed. Refresh before retrying.',!!confirmed,saved?.id);
    }finally{if(!disposed)setPersonnelBusy(false);}
  }
  function openEvaluation(employee,existing=null,frameworkKey=null){
    if(saving||disposed)return;
    closeEditor();
    showEvaluationEditor(find('editor'),employee,snapshot.settings,existing,
      fields=>evaluationMutation(()=>repository.saveEvaluationV3(employee.id,fields,existing?.id??null)),closeEditor,frameworkKey);showModal();
  }
  function openReview(row){
    if(saving||disposed)return;
    closeEditor();const panel=find('editor');showModal();
    add(panel,'h2','Review evaluation · '+row.period);
    const label=add(panel,'label','Review comment');const comment=add(label,'textarea');comment.maxLength=10000;
    const feedback=add(panel,'p','');feedback.setAttribute('role','status');
    const actions=add(panel,'div','','ee-editor-actions');
    for(const status of row.status==='Submitted'?['Reviewed','Returned']:['Finalized','Returned']){
      const button=add(actions,'button',status);button.type='button';
      button.addEventListener('click',()=>{
        if(status==='Returned'&&comment.value.trim().length<5){feedback.textContent='Enter a return reason of at least five characters.';return;}
        void evaluationMutation(()=>repository.reviewEvaluation(row.id,status,comment.value,row.revision));
      });
    }
    const cancel=add(actions,'button','Cancel');cancel.type='button';cancel.addEventListener('click',()=>{if(!saving)closeEditor();});
  }
  function renderEmployeeCard(parent,employee,frameworkKey=null){
    const card=add(parent,'article','','ee-card');
    const header=add(card,'div','','ee-person');
    avatar(header,employee);
    const name=add(header,'div','','ee-person-name');add(name,'h2',employee.name);add(name,'span',departmentLabel(employee.department),'ee-department-chip');card.dataset.department=departmentTone(employee.department);
    if(!employee.active)add(card,'p','Inactive');
    const details=add(card,'details','','ee-card-details');add(details,'summary','Employee details');
    if(employee.job_title)add(details,'p',employee.job_title);
    if(organizationLabel(employee))add(details,'p',organizationLabel(employee),'ee-organizational-context');
    if(employee.employee_code)add(details,'p','Directory identifier: '+employee.employee_code);
    const supervisor=snapshot.employees.find(row=>row.id===employee.supervisor_id);
    add(details,'p','Supervisor: '+(supervisor?.name||(employee.supervisor_id?'Not in current view':'Unassigned')));
    if(snapshot.scope==='management'){const edit=add(card,'button','Edit employee');edit.type='button';edit.addEventListener('click',()=>openEditor(employee));}
    const rows=employeeHistory(snapshot,employee.id);
    const hasReport=hasIndividualReport(snapshot,employee.id,frameworkKey);
    if(frameworkKey==='leadership-v3'&&!hasReport){
      const criteria=getVersionedCriteria(activeCatalogVersion(snapshot.settings),frameworkKey,employee.dda_department_id);
      if(criteria?.length){const button=add(card,'button','Criteria Report','ee-report-button');button.type='button';button.addEventListener('click',()=>{if(!saving){closeEditor();showLeadershipCriteria(find('editor'),employee.name,criteria,closeEditor);showModal();}});}
    }
    if(hasReport){
      const report=add(card,'button',frameworkKey==='leadership-v3'?'Criteria Report':'Report','ee-report-button');report.type='button';
      report.addEventListener('click',()=>{if(!saving){closeEditor();showEvaluationReport(find('editor'),individualReport(snapshot,employee.id,frameworkKey),button=>void exportReport(button,source=>individualReport(source,employee.id,frameworkKey)),closeEditor);showModal();}});
      const pdf=add(card,'button','Export individual PDF','ee-secondary-report');pdf.type='button';
      pdf.addEventListener('click',()=>void exportReport(pdf,source=>individualReport(source,employee.id,frameworkKey)));
    }
    const latest=frameworkKey?currentPeriodCompleted(snapshot,employee.id,frameworkKey):latestCompleted(rows);
    const score=add(card,'div','','ee-score-strip');
    add(score,'strong',latest?latest.score.score.toFixed(2):'Not evaluated');
    if(latest)add(score,'span',latest.score.label+' · '+latest.row.period);
    if(latest){score.dataset.rated='true';score.dataset.classification=latest.score.label;}
    if(frameworkKey==='leadership-v3'){score.setAttribute('aria-label','Leadership Score');add(score,'span','Leadership Score');}
    if(frameworkKey==='leadership-v3')add(name,'p',visibleTeam(snapshot,employee.id).length+' team members');
    if(staffCatalogStatus(employee,snapshot.settings).key==='excluded'){
      const policy=add(card,'p','Staff Evaluation excluded by approved policy. Quick and Leadership remain available under existing evaluation eligibility.','ee-policy-note');
      policy.dataset.eeStaffPolicy='excluded';
    }
    const actions=evaluationPeriodActions(snapshot,employee,frameworkKey);
    if(actions.canCreate&&typeof repository.saveEvaluationV3==='function'){
      if(activeCatalogVersion(snapshot.settings)===NEXT_CATALOG_VERSION){
        for(const key of actions.creatableFrameworks){const button=add(card,'button','New '+frameworkLabel(key)+' evaluation','ee-primary');button.type='button';button.addEventListener('click',()=>openEvaluation(employee,null,key));}
      }else{
        const button=add(card,'button','New evaluation','ee-primary');button.type='button';button.addEventListener('click',()=>openEvaluation(employee,null,frameworkKey));
      }
    }
    if(typeof repository.saveEvaluationV3==='function')for(const current of actions.resumable){
      const label=actions.resumable.length===1?'Resume evaluation':'Resume '+frameworkLabel(current.framework_key)+' evaluation';
      const button=add(card,'button',label,'ee-primary');button.type='button';button.addEventListener('click',()=>openEvaluation(employee,current));
    }
    // Keep evaluation actions first and supporting employee metadata optional.
    for(const report of card.querySelectorAll('.ee-report-button,.ee-secondary-report'))card.insertBefore(report,card.querySelector('.ee-primary')||details);
    card.insertBefore(score,card.querySelector('.ee-report-button,.ee-secondary-report,.ee-primary')||details);
    card.append(details);
    if(rows.length){
      const trends=individualTrends(rows);
      if(trends.length){
        const trend=add(card,'details','');add(trend,'summary','Individual performance trends');
        for(const group of trends){
          add(trend,'h3',group.framework+' · '+group.version);
          for(const point of group.points)add(trend,'p',point.period+' · '+point.score.toFixed(2));
        }
      }
      const history=add(card,'details','');add(history,'summary','View evaluation history');add(history,'p',rows.length+' evaluation record'+(rows.length===1?'':'s'));
      const filters=add(history,'div','','ee-editor-fields');
      const options=historyOptions(rows),fields={};
      for(const [key,label,items] of [['type','Evaluation type',options.types],['department','Historical department',options.departments],['evaluator','Historical evaluator',options.evaluators],['sort','History order',[{value:'newest',label:'Newest first'},{value:'oldest',label:'Oldest first'}]]]){
        const select=add(add(filters,'label',label),'select');select.setAttribute('aria-label',label);
        if(key!=='sort'){const op=add(select,'option','All');op.value='';}
        for(const item of items){const op=add(select,'option',item.label);op.value=item.value;}
        fields[key]=select;select.addEventListener('change',drawHistory);
      }
      for(const [key,label] of [['from','History from date'],['to','History through date']]){
        const input=add(add(filters,'label',label),'input');input.type='date';input.setAttribute('aria-label',label);
        fields[key]=input;input.addEventListener('change',drawHistory);
      }
      const filteredExport=add(history,'button','Export filtered history PDF');filteredExport.type='button';
      const readFilters=()=>Object.fromEntries(Object.entries(fields).map(([key,el])=>[key,el.value]));
      filteredExport.onclick=()=>void exportReport(filteredExport,source=>individualReport(source,employee.id,null,readFilters()));
      const records=add(history,'div');records.dataset.eeHistoryRecords='';
      function drawHistory(){
       records.replaceChildren();
       const filters=readFilters();
       const matching=filterHistory(rows,filters);
       filteredExport.disabled=!hasIndividualReport(snapshot,employee.id,null,filters);
       if(!matching.length)add(records,'p','No matching evaluation history.');
       for(const row of matching){
        const detail=add(records,'div','','ee-history');
        add(detail,'strong',row.period+' · '+row.status);
        add(detail,'p',new Date(row.created_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' (UTC+8)');
        const scoring=describeStoredEvaluation(row);
        add(detail,'p',scoring.label+' score: '+(scoring.score??'Unavailable'));
        if(snapshot.scope==='management'&&typeof repository.reviewEvaluation==='function'&&['Submitted','Reviewed'].includes(row.status)){
          const button=add(detail,'button','Review evaluation');button.type='button';button.addEventListener('click',()=>openReview(row));
        }
        if(row.review_comment)add(detail,'p','Review comment: '+row.review_comment);
        for(const [key,label] of [['comments','Comments'],['strengths','Strengths'],['improvements','Areas for improvement'],['recommendation','Recommendation']])if(row[key])add(detail,'p',label+': '+row[key]);
        if(Array.isArray(row.criteria_snapshot)){
          add(detail,'p','Original department: '+(row.department_snapshot?.name??'Unavailable'));
          add(detail,'p','Original supervisor: '+(row.supervisor_snapshot?.name??'Unassigned or unavailable'));
          add(detail,'p','Original position: '+(row.employee_snapshot?.jobTitle??'Unavailable'));
          add(detail,'p','Original employee: '+(row.employee_snapshot?.name??'Unavailable'));
          add(detail,'p','Original evaluator: '+(row.evaluator_snapshot?.name??'Unavailable'));
          for(const criterion of row.criteria_snapshot)add(detail,'p',criterion.title+': '+(row.ratings?.[criterion.id]??'Not rated'));
        }
        if (scoring.framework!=='legacy-weighted-v2') {
          add(detail,'p','Framework: '+scoring.framework+' · Criteria version: '+(scoring.criteriaVersion??'Unknown'));
        }
       }
      }
      drawHistory();
    }
  }
  function renderDirectory(){
    if(!snapshot)return;
    const activated=activeCatalogVersion(snapshot.settings)===NEXT_CATALOG_VERSION;
    const framework=activated?find('assessment').value||null:snapshot.scope==='team'?'staff-v3':null;
    const reportFramework=framework||'staff-v3';
    if(snapshot.scope==='team')renderReferenceMetrics(find('metrics'),visibleTeam(snapshot,snapshot.actor.id),reportFramework,'Team');
    const rows=filterEmployees(snapshot,find('search').value,departmentFilterId(find('department').value),find('filter-status').value).filter(row=>
      organizationMatches(row,find('org-team').value,find('org-department').value)&&
      (snapshot.scope!=='team'||matchesEvaluationStatus(snapshot,row.id,reportFramework,teamStatus)));
    const exportButton=find('export-roster');
    exportButton.hidden=snapshot.scope==='personal';exportButton.disabled=!rows.length;
    exportButton.onclick=()=>void exportReport(exportButton,source=>rosterReport(source,rows.map(row=>row.id),reportFramework,{title:activated?frameworkLabel(reportFramework)+' evaluation roster report':source.scope==='team'?'Supervisor team report':'Staff evaluation roster report'}));
    const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
    page=Math.min(page,pages-1);
    const grid=find('grid');grid.replaceChildren();
    find('count').textContent=rows.length+' matching employee'+(rows.length===1?'':'s');
    if(!rows.length)add(grid,'p','No matching employees.');
    for(const employee of rows.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE))renderEmployeeCard(grid,employee,framework);
    find('page').textContent='Page '+(page+1)+' of '+pages;
    find('prev').disabled=page===0;find('next').disabled=page>=pages-1;refreshAvatars();
  }
  function render(){
    const metrics=directoryMetrics(snapshot);
    const management=snapshot.scope==='management';
    const team=snapshot.scope==='team';
    find('period-shortcut').hidden=!management;find('departments-shortcut').hidden=!management||typeof repository.loadPersonnel!=='function';
    root.querySelector('.ee-header h1').textContent=team?'Supervisor View':'Employee Evaluations';
    const heading=root.querySelector('.ee-header > div:first-child');
    heading.querySelector('.ee-team-identity')?.remove();
    if(team){const identity=add(heading,'div','','ee-team-identity ee-person');avatar(identity,snapshot.actor);add(identity,'strong',snapshot.actor.name);add(identity,'span',visibleTeam(snapshot,snapshot.actor.id).length+' team members','ee-reference-count');}
find('add').hidden=!management;find('personnel').hidden=!management||typeof repository.loadPersonnel!=='function';find('status-filter').hidden=!management;
    if(!management)find('filter-status').value='active';
    const version=activeCatalogVersion(snapshot.settings),activated=version===NEXT_CATALOG_VERSION;
    const selectorFramework=find('assessment'),previousFramework=selectorFramework.value;
    find('assessment-label').hidden=!activated||snapshot.scope==='personal';
    selectorFramework.replaceChildren();
    const choices=management?['','staff-v3','quick-v3','leadership-v3']:['staff-v3','quick-v3'];
    for(const key of choices){const option=add(selectorFramework,'option',key?frameworkLabel(key)+' Evaluation':'All frameworks');option.value=key;}
    if(choices.includes(previousFramework))selectorFramework.value=previousFramework;
    const completion=periodCompletion(snapshot);
    const area=find('metrics');area.replaceChildren();
    if(team)renderReferenceMetrics(area,visibleTeam(snapshot,snapshot.actor.id),selectorFramework.value||'staff-v3','Team');
    else {
      const roster=filterEmployees(snapshot);
      const evaluated=roster.filter(row=>currentPeriodCompleted(snapshot,row.id,'staff-v3')||currentPeriodCompleted(snapshot,row.id,'quick-v3')||currentPeriodCompleted(snapshot,row.id,'leadership-v3')).length;
      const average=historicalAverage(snapshot.evaluations.filter(row=>row.period===snapshot.settings?.active_period&&roster.some(person=>person.id===row.employee_id)),'staff-v3',version||CATALOG_VERSION);
      for(const [label,value] of [['Employees',metrics.employees],['Evaluated',evaluated],['Avg staff score',average?.toFixed(2)??'—'],['Engineering',metrics.engineering],['Directory',metrics.employees+' / '+snapshot.employees.length]]){
        const card=add(area,'div','','ee-metric');add(card,'span',label);add(card,'strong',value);
      }
    }
    const period=find('period');period.replaceChildren();
    period.dataset.window=snapshot.settings?.evaluation_window??'unknown';
    const periodState=snapshot.settings?.evaluation_window;
    add(period,'h2',periodState==='Open'?'Evaluations Open':periodState==='Grace Period'?'Evaluations in Grace Period':periodState==='Closed'?'Evaluations Closed':'Evaluation period');
    if(management){const configure=add(period,'button','Configure','ee-period-configure');configure.type='button';configure.addEventListener('click',openPeriodDialog);}
    period.hidden=snapshot.scope==='personal';
    if(snapshot.scope!=='personal')add(period,'p',snapshot.settings?'Current period: '+snapshot.settings.active_period:'No evaluation period configured.');
    const departments=find('departments');departments.replaceChildren();add(departments,'h2','Department distribution');
    const summary=add(departments,'details','','ee-history');
    add(summary,'summary','Historical departmental performance');
    const groups=performanceGroups(snapshot.evaluations);
    if(!groups.length)add(summary,'p','No completed evaluation scores available.');
    for(const group of groups)add(summary,'p',group.department+' · '+group.framework+' · '+group.version+' · '+group.average.toFixed(2)+' ('+group.count+' evaluations)');
    const chips=add(departments,'div','','ee-chips');departments.insertBefore(chips,summary);
    const selector=find('department'),selection=selector.value;
    selector.replaceChildren();
    const all=add(selector,'option','All departments');all.value='';
    const options=new Map(metrics.departments.map(row=>[row.id,row]));
    if(management)for(const row of snapshot.employees){const id=departmentKey(row.department);if(!options.has(id))options.set(id,{id,label:departmentLabel(row.department),count:0});}
    const allChip=add(chips,'button','All Departments','ee-department-chip');allChip.type='button';allChip.addEventListener('click',()=>{selector.value='';page=0;renderDirectory();});
    for(const department of options.values()){
      if(department.count>0){
        const chip=add(chips,'button',department.label+': '+department.count,'ee-department-chip');chip.type='button';chip.dataset.department=departmentTone(department.id);
        chip.addEventListener('click',()=>{selector.value=departmentFilterValue(department.id);page=0;renderDirectory();});
      }
      const option=add(selector,'option',department.label);option.value=departmentFilterValue(department.id);
    }
    if([...selector.options].some(option=>option.value===selection))selector.value=selection;
    const orgPanel=find('organization');orgPanel.replaceChildren();
    const visible=filterEmployees(snapshot,'','',management?'all':'active');
    const org=organizationOptions(visible);
    for(const [key,items,all] of [['org-team',org.teams,'All organizational teams'],['org-department',org.departments,'All organizational departments']]){
      setOrganizationOptions(find(key),items,all);find(key+'-label').hidden=!items.length;
    }
    orgPanel.hidden=!org.teams.length&&!org.departments.length;
    if(!orgPanel.hidden){
      add(orgPanel,'h2','Current organizational structure');
      const active=filterEmployees(snapshot),counts=organizationOptions(active);
      // The organizational filters remain available without explanatory text.
      const chips=add(orgPanel,'div','','ee-chips');
      for(const item of counts.teams){
        const chip=add(chips,'button',item.label+': '+item.count,'ee-department-chip');chip.type='button';
        chip.addEventListener('click',()=>{find('org-team').value=item.value;page=0;renderDirectory();});
      }
    }
    const own=find('own');own.replaceChildren();own.hidden=!team;
    if(team){add(own,'h2','Your personal evaluation history');renderEmployeeCard(own,snapshot.actor);find('directory').append(own);}
    const teamFilters=find('team-status');teamFilters.replaceChildren();teamFilters.hidden=snapshot.scope!=='team';
    find('search').placeholder=team?'Search team…':'Search employees…';
    find('search').setAttribute('aria-label',team?'Search team':'Search employees');
    if(snapshot.scope==='team')addStatusFilters(teamFilters,teamStatus,value=>{teamStatus=value;page=0;renderDirectory();});
    renderDirectory();showView();renderNotices();find('body').hidden=false;refreshAvatars();
  }
  function clearDirectory(){
    closeEditor();find('add').hidden=true;find('personnel').hidden=true;find('period-shortcut').hidden=true;find('departments-shortcut').hidden=true;
    snapshot=null;find('body').hidden=true;find('reference').replaceChildren();find('analytics').replaceChildren();find('grid').replaceChildren();find('metrics').replaceChildren();
    find('period').replaceChildren();find('departments').replaceChildren();find('organization').replaceChildren();find('organization').hidden=true;find('own').replaceChildren();find('notice-list').replaceChildren();find('sync-status').textContent='';
  }
  function showSnapshotStatus(){
    find('status').textContent=({personal:'Personal view',team:'Supervisor view',management:'Management view'})[snapshot.scope]+
      (snapshot.employees.some(row=>Array.isArray(row.organizationalTeams))?'':' · Teams membership unavailable');
  }
  function noteSynchronization(change){
    if(!change.message)return;
    notices=addEvaluationNotice(notices,{message:change.message,confirmed:true});
    find('sync-status').textContent=change.message;renderNotices();
  }
  async function refresh({preservePage=false}={}){
    const request=++serial;
    const priorPage=page,prior=snapshot;
    clearDirectory();publishNavigation('none');find('sync-status').textContent='';
    find('refresh').disabled=true;find('status').textContent='Loading employee records…';
    try{
      const result=await repository.load();
      if(disposed||request!==serial)return false;
      const scope=result.scope+'|'+result.actor.id;
      if(noticeScope&&noticeScope!==scope)notices=[];
      noticeScope=scope;
      if(prior&&(prior.scope!==result.scope||prior.actor.id!==result.actor.id)){selectedView='directory';teamId=null;teamStatus='all';}
      snapshot=result;
      if(initialView){
        initialView=false;
        const requested=readView?.();
        if(result.scope==='management'&&isEmployeeEvaluationView(requested))selectedView=requested;
      }
      page=preservePage?priorPage:0;render();showSnapshotStatus();
      if(prior&&!saving)noteSynchronization(evaluationSnapshotChanges(prior,result));
      return true;
    }catch{
      if(disposed||request!==serial)return false;
      snapshot=null;find('body').hidden=true;
      find('status').textContent='Employee Evaluation could not load. Confirm your employee mapping and workspace access, then retry.';
      return false;
    }finally{if(!disposed&&request===serial){find('refresh').disabled=false;lastActivity=Date.now();}}
  }
  for(const key of ['search','department','filter-status','org-team','org-department','assessment'])find(key).addEventListener(key==='search'?'input':'change',()=>{page=0;renderDirectory();});
  find('prev').addEventListener('click',()=>{page=Math.max(0,page-1);renderDirectory();});
  find('next').addEventListener('click',()=>{page++;renderDirectory();});
  find('refresh').addEventListener('click',()=>{if(!saving){find('write-status').textContent='';void refresh();}});
  find('add').addEventListener('click',()=>openEditor());
  find('personnel').addEventListener('click',()=>void openPersonnel());
  find('period-shortcut').addEventListener('click',openPeriodDialog);
  find('departments-shortcut').addEventListener('click',()=>void openDepartments());
  find('manual').addEventListener('click',()=>{if(snapshot&&!saving){closeEditor();showEvaluationManual(find('editor'),closeEditor,snapshot.settings);showModal();}});
  for(const [id,,target] of EMPLOYEE_EVALUATION_NAV)find(target).addEventListener('click',()=>selectView(id));
  for(const [key,icon] of [['refresh','refresh-cw'],['period-shortcut','calendar-days'],['departments-shortcut','building-2'],['personnel','users'],['add','plus'],['gm','layout-dashboard'],['supervisor','users'],['tab-configuration','sliders-horizontal'],['analytics-tab','chart-no-axes-column'],['manual','book-open']]){
    const button=find(key);button.insertAdjacentHTML('afterbegin',oiIcon(icon,16));
  }
  // Only refresh an idle visible directory. Never interrupt an editor, expanded
  // history, active download, mutation, or another view with local selections.
  const markActivity=()=>{lastActivity=Date.now();};
  for(const event of ['pointerdown','keydown','input','change'])root.addEventListener(event,markActivity);
  const idleState=()=>{
    const focusedField=Boolean(doc.activeElement&&root.contains(doc.activeElement)&&doc.activeElement.matches('input,select,textarea,[contenteditable="true"]'));
    return {visible:doc.visibilityState==='visible',idleMs:Date.now()-lastActivity,view:selectedView,
      editing:!find('editor').hidden,detailsOpen:!!root.querySelector('details[open]'),saving,exporting:exportsInProgress>0,
      loading:find('refresh').disabled,focusedField};
  };
  async function synchronizeIdle(){
    if(disposed||syncing||!snapshot||!root.isConnected||!shouldRefreshEvaluation(idleState()))return;
    if(typeof repository.probeSnapshot!=='function'){void refresh({preservePage:true});return;}
    const source=snapshot,request=serial,activityAtStart=lastActivity;
    syncing=true;
    try{
      const probe=await repository.probeSnapshot(source);
      if(disposed||serial!==request||snapshot!==source||!repository.isSnapshotCurrent(source))return;
      const change=evaluationSnapshotChanges(source,probe.snapshot);
      // Scope changes cannot preserve a now-outdated view. Same-scope updates
      // wait until the user is idle again if interaction began during the read.
      if(!change.scopeChanged&&(activityAtStart!==lastActivity||!shouldRefreshEvaluation(idleState())))return;
      if(!change.changed)return;
      if(change.scopeChanged){clearDirectory();notices=[];noticeScope=probe.snapshot.scope+'|'+probe.snapshot.actor.id;}
      snapshot=probe.adopt();render();showSnapshotStatus();noteSynchronization(change);
    }catch{
      if(!disposed&&serial===request&&snapshot===source&&!saving){
        repository.invalidateSnapshot(source);
        if(activityAtStart===lastActivity&&shouldRefreshEvaluation(idleState())){
          clearDirectory();
          find('status').textContent='Employee Evaluation synchronization failed. Refresh to verify current access.';
        }else find('sync-status').textContent='Could not check the latest records. Refresh before continuing.';
      }
    }finally{syncing=false;if(!disposed)lastActivity=Date.now();}
  }
  const refreshIdle=()=>void synchronizeIdle();
  const timer=doc.defaultView.setInterval(refreshIdle,30000);
  doc.addEventListener('visibilitychange',refreshIdle);
  return {ready:refresh(),selectView,dispose(){disposed=true;serial++;snapshot=null;doc.defaultView.clearInterval(timer);doc.removeEventListener('visibilitychange',refreshIdle);root.remove();}};
}
