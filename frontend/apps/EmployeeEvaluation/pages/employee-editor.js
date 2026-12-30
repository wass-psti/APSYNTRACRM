import {departmentLabel} from '../domain/directory.js';
import {supervisorOptions} from '../domain/employee-profile.js';
export function showEmployeeEditor(container,snapshot,employee,onSave,onCancel){
 const doc=container.ownerDocument;container.replaceChildren();
 function node(parent,tag,text){const item=doc.createElement(tag);if(text!==undefined)item.textContent=text;parent.append(item);return item;}
 const form=node(container,'form');form.className='ee-editor ee-employee-editor';
 const content=node(form,'div');content.className='ee-employee-editor-content';
 node(content,'h2',employee?'Edit '+employee.name:'Add employee');
 node(content,'p',employee?'Identifiers, email and application roles remain under existing identity contracts. For employees with an APSYNTRA account, name, position and department come from Manage workspace → Teams.':'Create an unlinked directory record using a verified employee code or existing canonical CRM identifier. This does not create an account or grant access.');
 const fields=node(content,'div');fields.className='ee-editor-fields';
 function field(label,name,value,type='text',max){
  const input=node(node(fields,'label',label),'input');input.name=name;input.type=type;input.value=value??'';if(max)input.maxLength=max;return input;
 }
 const name=field('Employee name','name',employee?.name,'text',200);name.required=true;
 const code=field('Directory identifier','employeeCode',employee?.employee_code,'text',80);
 const email=field('Employee email','email',employee?.email,'email',254);
 code.readOnly=email.readOnly=Boolean(employee);code.required=email.required=!employee;
 const job=field('Position','jobTitle',employee?.job_title);
 const department=field('Department','department',employee?.department);
 const suggestions=node(content,'datalist');suggestions.id='ee-directory-departments';department.setAttribute('list',suggestions.id);
 for(const label of [...new Set(snapshot.employees.map(row=>row.department?.trim()).filter(Boolean))].sort())node(suggestions,'option').value=label;
 const supervisor=node(node(fields,'label','Supervisor'),'select');supervisor.name='supervisorId';supervisor.setAttribute('aria-label','Supervisor');
 node(supervisor,'option','Unassigned').value='';
 for(const row of supervisorOptions(snapshot.employees,employee?.id))node(supervisor,'option',row.name+' · '+departmentLabel(row.department)).value=row.id;
 if(employee?.supervisor_id&&![...supervisor.options].some(o=>o.value===employee.supervisor_id))node(supervisor,'option','Existing supervisor (review required)').value=employee.supervisor_id;
 supervisor.value=employee?.supervisor_id??'';
 const status=node(node(fields,'label','Directory status'),'select');status.name='active';status.setAttribute('aria-label','Directory status');
 node(status,'option','Active').value='true';node(status,'option','Inactive').value='false';status.value=String(employee?.active??true);
 if(employee?.id===snapshot.actor.id)status.disabled=true;
 const actions=node(form,'footer');actions.className='ee-editor-actions ee-employee-editor-footer';
 const save=node(actions,'button','Save employee');save.type='submit';
 const cancel=node(actions,'button','Cancel');cancel.type='button';cancel.addEventListener('click',onCancel);
 form.addEventListener('submit',async event=>{
  event.preventDefault();if(save.disabled)return;
  const values={name:name.value,employeeCode:code.value,email:email.value,jobTitle:job.value,department:department.value,supervisorId:supervisor.value,active:status.value==='true'};
  save.disabled=cancel.disabled=true;
  try{await onSave(employee,values);}finally{if(form.isConnected)save.disabled=cancel.disabled=false;}
 });
 container.hidden=false;name.focus();
}
