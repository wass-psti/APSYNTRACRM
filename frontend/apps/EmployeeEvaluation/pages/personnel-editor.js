import {planPersonnelImport,executePersonnelImport} from '../domain/personnel-import.js';
import {duplicateCandidates} from '../domain/duplicates.js';
// Shared directory controls. No automatic enrollment or writes on load.
export function showPersonnelEditor(container,directory,employees,repository,{onClose,onEmployeeChange,onDepartmentChange,onBatchChange,isCurrent,onBusy=()=>{}}){
 const doc=container.ownerDocument;
 const add=(parent,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 const button=(parent,text,action)=>{const el=add(parent,'button',text);el.type='button';el.addEventListener('click',action);return el;};
 const option=(select,value,label)=>{const el=add(select,'option',label);el.value=value;return el;};
 const select=(parent,label)=>{const el=add(add(parent,'label',label),'select');el.setAttribute('aria-label',label);return el;};
 container.replaceChildren();container.hidden=false;
 add(container,'h2','Personnel and departments');
 add(container,'p','Explicitly enroll existing personnel. This does not grant application access or change CRM account status.');
 add(container,'p',directory.organizationalReferenceReady?
  'Teams department is the current organizational assignment. DDA and recorded evaluation departments remain separate.':
  'Teams department reference is unavailable; existing evaluation and DDA records remain unchanged.');
 const orgDepartment=row=>row&&Object.hasOwn(row,'organizationalDepartment')?
  ' · Teams department: '+(row.organizationalDepartment??'Unassigned'):'';
 const orgTeams=row=>Array.isArray(row?.organizationalTeams)?
  ' · Teams: '+(row.organizationalTeams.map(team=>team.name).join(', ')||'No team'):'';
 if(directory.teamReferenceReady)add(container,'p','Team memberships are maintained in Teams. Enrollment does not change membership or evaluation access.');
 const actions=add(container,'div');actions.className='ee-editor-actions';
 const personnelTab=button(actions,'Personnel',()=>renderPersonnel());
 const departmentTab=button(actions,'Departments',()=>void renderDepartments());
 const duplicateTab=button(actions,'Duplicate review',()=>renderDuplicates());
 const importTab=button(actions,'Import registered personnel',()=>renderImport());
 button(actions,'Close',onClose);
 const content=add(container,'div');content.className='ee-personnel-content';const status=add(container,'p');status.setAttribute('role','status');
 let renderSerial=0,busy=false;
 const active=()=>container.isConnected&&isCurrent();
 const controls=()=>Array.from(container.querySelectorAll('button,input,select'));
 function renderPersonnel(){
  if(busy||!active())return;
  renderSerial++;content.replaceChildren();status.textContent='';
  personnelTab.setAttribute('aria-pressed','true');departmentTab.setAttribute('aria-pressed','false');duplicateTab.setAttribute('aria-pressed','false');importTab.setAttribute('aria-pressed','false');
  add(content,'h3','Verified personnel selection');
  const search=add(add(content,'label','Search verified personnel'),'input');search.type='search';
  const person=select(content,'Verified personnel');const details=add(content,'p');
  const link=button(content,'Enroll selected personnel',()=>void mutate(()=>repository.linkPersonnel(person.value),onEmployeeChange));
  function selected(){return directory.personnel.find(row=>row.personId===person.value);}
  function describe(){
   const row=selected();
   link.disabled=!row||Boolean(row.linkedEmployeeId||row.conflictingEmailEmployeeId||
     (row.conflictingEmployeeId&&row.conflictingEmployeeId!==row.matchingUnlinkedEmployeeId));
   link.textContent=row?.matchingUnlinkedEmployeeId?'Link existing employee':'Enroll selected personnel';
   details.textContent=row?row.name+' · '+row.email+' · '+row.department+orgDepartment(row)+orgTeams(row)+' · Personnel ID: '+row.personId+
     (row.linkedEmployeeId?' · Already enrolled':row.matchingUnlinkedEmployeeId?' · Existing unlinked employee':
       row.conflictingEmployeeId||row.conflictingEmailEmployeeId?' · Identity conflict; reconcile first':' · Available for enrollment'):'Select a verified person.';
  }
  function filter(){
   const query=search.value.trim().toLowerCase(),prior=person.value;
   person.replaceChildren();option(person,'','Select personnel');
   for(const row of directory.personnel.filter(row=>[row.name,row.email,row.department,row.employeeCode,row.organizationalDepartment,orgTeams(row)].some(value=>String(value??'').toLowerCase().includes(query))))
    option(person,row.personId,row.name+' · '+row.department+orgDepartment(row)+orgTeams(row)+(row.linkedEmployeeId?' (enrolled)':''));
   if([...person.options].some(item=>item.value===prior))person.value=prior;
   describe();
  }
  search.addEventListener('input',filter);person.addEventListener('change',describe);filter();
  add(content,'h3','Employee participation and department assignment');
  const employee=select(content,'Employee');option(employee,'','Select employee');
  for(const row of employees)option(employee,row.id,row.name+(row.active?'':' (inactive)'));
  const department=select(content,'Canonical department');
  add(content,'p','Only for directory records without an APSYNTRA account. Employees with an account follow their department in Manage workspace → Teams.');option(department,'','Select department');
  for(const row of directory.departments)option(department,row.id,row.name);
  const history=add(content,'p');
  const assign=button(content,'Assign department',()=>void mutate(()=>repository.assignDepartment(employee.value,department.value),onEmployeeChange));
  const lifecycle=button(content,'Change participation',()=>{const row=employees.find(row=>row.id===employee.value);if(row)void mutate(()=>repository.changeLinkedLifecycle(row.id,!row.active),onEmployeeChange);});
  function employeeChanged(){
   const row=employees.find(row=>row.id===employee.value),meta=directory.employees.find(row=>row.id===employee.value);
   department.value=meta?.departmentId??'';
   history.textContent=row?'Recorded department: '+(row.department??'Unassigned')+orgDepartment(meta)+orgTeams(meta)+' · '+(meta?.linked?'Linked account':'Unlinked employee'):'Select an employee.';
   lifecycle.textContent=row?.active?'Deactivate participation':'Reactivate participation';
   lifecycle.disabled=!meta?.linked;
   // CP-WS-DIRECTORY-SOURCE-07: account-linked employees take their department from Teams.
   assign.disabled=!row||!department.value||meta?.linked===true;
   if(meta?.linked===true)history.textContent+=' · Department is set in Manage workspace → Teams';
  }
  employee.addEventListener('change',employeeChanged);department.addEventListener('change',()=>{assign.disabled=!employee.value||!department.value||directory.employees.find(row=>row.id===employee.value)?.linked===true;});employeeChanged();
 }
 async function mutate(operation,after){
  if(busy||!active())return;
  busy=true;onBusy(true);const prior=controls().map(el=>[el,el.disabled]);for(const [el] of prior)el.disabled=true;
  let result,error;
  try{result=await operation();}catch(cause){error=cause;}
  try{if(active())await after(result,error);}
  finally{busy=false;onBusy(false);if(active())for(const [el,disabled] of prior)if(el.isConnected)el.disabled=disabled;}
 }
 function renderDuplicates(){
  if(busy||!active())return;
  renderSerial++;content.replaceChildren();status.textContent='';
  personnelTab.setAttribute('aria-pressed','false');departmentTab.setAttribute('aria-pressed','false');duplicateTab.setAttribute('aria-pressed','true');importTab.setAttribute('aria-pressed','false');
  add(content,'h3','Potential duplicate employee records');
  add(content,'p','Matching identifiers, emails or normalized names are review candidates only. Review the records and existing identity links before any correction. No records are merged or removed here.');
  const groups=duplicateCandidates(employees);
  if(!groups.length)add(content,'p','No duplicate candidates found in the loaded directory.');
  for(const group of groups){
   const detail=add(content,'details');add(detail,'summary',group.label+' match · '+group.rows.length+' records');
   for(const row of group.rows){
    add(detail,'p',row.name+' · '+(row.employee_code||'No directory identifier')+' · '+(row.email||'No email')+' · '+(row.department||'Unassigned')+' · '+(row.active?'Active':'Inactive'));
    add(detail,'p','Internal record ID: '+row.id);
   }
  }
 }
 function renderImport(){
  if(busy||!active())return;
  const serial=++renderSerial;content.replaceChildren();status.textContent='';
  personnelTab.setAttribute('aria-pressed','false');departmentTab.setAttribute('aria-pressed','false');duplicateTab.setAttribute('aria-pressed','false');importTab.setAttribute('aria-pressed','true');
  add(content,'h3','Import existing registered personnel');
  add(content,'p','Select a UTF-8 CSV file with one column headed person_id (1–50 rows). Use exact registered personnel IDs shown in Personnel. No names or emails are used for matching. This operation only enrolls existing verified accounts and does not grant application access.');
  const file=add(add(content,'label','Personnel CSV file'),'input');file.type='file';file.accept='.csv,text/csv';
  const results=add(content,'div');results.dataset.eeImportPreview='';
  let plan=[];
  const confirm=button(content,'Enroll eligible personnel',()=>{if(plan.some(row=>row.status==='Eligible'))void mutate(()=>executePersonnelImport(repository,plan,{isCurrent:active}),onBatchChange);});
  confirm.disabled=true;
  file.addEventListener('change',async()=>{
   const request=++renderSerial;plan=[];confirm.disabled=true;results.replaceChildren();
   try{
    const selected=file.files?.[0];
    if(!selected)return;
    if(selected.size>65536)throw Error('Choose a CSV file no larger than 64 KiB.');
    const text=await selected.text();
    if(!active()||request!==renderSerial)return;
    plan=planPersonnelImport(text,directory,employees);
    for(const row of plan)add(results,'p',(row.name?row.name+' · ':'')+row.personId+' · '+row.status);
    const eligible=plan.filter(row=>row.status==='Eligible').length;
    add(results,'p',eligible+' eligible · '+(plan.length-eligible)+' excluded. Confirm to enroll only eligible rows. Each enrollment is verified before the next; a failure stops the batch.');
    confirm.textContent='Enroll '+eligible+' eligible personnel';
    confirm.disabled=!eligible;
   }catch(error){if(active()&&request===renderSerial)add(results,'p',error.message||'Unable to read CSV.');}
  });
 }
 async function renderDepartments(){
  if(busy||!active())return;
  const serial=++renderSerial;content.replaceChildren();status.textContent='Loading shared department catalog…';
  personnelTab.setAttribute('aria-pressed','false');departmentTab.setAttribute('aria-pressed','true');duplicateTab.setAttribute('aria-pressed','false');importTab.setAttribute('aria-pressed','false');
  let snapshot;
  try{snapshot=await repository.loadSharedDepartments();}catch(error){if(active()&&serial===renderSerial)status.textContent='Shared department catalog unavailable. Refresh before retrying.';return;}
  if(!active()||serial!==renderSerial)return;
  status.textContent=snapshot.recoveries.length?'Previous department request reconciled. Review the current catalog.':'';
  add(content,'h3','Shared DDA department catalog');
  add(content,'p','Changes are shared with Task Traceability. Existing evaluation department labels are preserved.');
  const record=select(content,'Department to edit');option(record,'','Create department');
  for(const row of snapshot.departments)option(record,row.id,row.name);
  const name=add(add(content,'label','Department name'),'input');name.maxLength=120;
  const short=add(add(content,'label','Abbreviation'),'input');short.maxLength=8;
  const parent=select(content,'Parent department');
  function populate(){
   const row=snapshot.departments.find(row=>row.id===record.value);
   name.value=row?.name??'';short.value=row?.short??'';parent.replaceChildren();option(parent,'','None');
   for(const item of snapshot.departments.filter(item=>!item.parentId&&item.id!==record.value))option(parent,item.id,item.name);
   parent.value=row?.parentId??'';
  }
  record.addEventListener('change',populate);populate();
  button(content,'Save department',()=>void mutate(()=>repository.saveSharedDepartment({name:name.value,short:short.value,parentId:parent.value||null},record.value),onDepartmentChange));
 }
 renderPersonnel();
}
