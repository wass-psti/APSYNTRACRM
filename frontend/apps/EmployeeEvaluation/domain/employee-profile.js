// Keep existing identity and role authority outside the profile editor.
const optional=value=>String(value??'').trim()||null;
export function employeeProfileInput(values,creating=false){
 const name=String(values.name??'').trim();
 if(!name||name.length>200)throw Error('Enter an employee name (1–200 characters).');
 if(typeof values.active!=='boolean')throw Error('Choose an employee status.');
 const input={name,jobTitle:optional(values.jobTitle),department:optional(values.department),supervisorId:optional(values.supervisorId),active:values.active};
 if(creating){
  const code=String(values.employeeCode??'').trim(),email=String(values.email??'').trim().toLowerCase();
  if(!code||code.length>80)throw Error('Enter a verified directory identifier.');
  if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Enter a valid employee email.');
  Object.assign(input,{employeeCode:code,email,role:'employee'});
 }
 return input;
}
export function employeeProfilePatch(employee,values){
 if(!Number.isSafeInteger(employee.revision)||employee.revision<1)throw Error('Refresh to retrieve the current employee revision.');
 const input=employeeProfileInput(values);
 const old={name:employee.name,jobTitle:employee.job_title??null,department:employee.department??null,supervisorId:employee.supervisor_id??null,active:employee.active};
 const patch={revision:employee.revision};
 for(const key of Object.keys(input))if(input[key]!==old[key])patch[key]=input[key];
 return patch;
}
export function supervisorOptions(employees,targetId){
 const excluded=new Set(targetId?[targetId]:[]);
 let changed=true;
 while(changed){
  changed=false;
  for(const row of employees)if(excluded.has(row.supervisor_id)&&!excluded.has(row.id)){excluded.add(row.id);changed=true;}
 }
 return employees.filter(row=>row.active&&['admin','supervisor'].includes(row.role)&&!excluded.has(row.id))
  .slice().sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
}
export function employeeWriteMessage(error){
 const message=String(error?.message??'');
 if(message.includes('EMPLOYEE_EVAL_TEAMS_MANAGED'))return 'Name, position and department of employees with an APSYNTRA account are set in Manage workspace → Teams.';
 if(message.includes('EMPLOYEE_EVAL_LINKED_IDENTITY_PROTECTED'))return 'The existing linked-account lifecycle contract rejected this change.';
 if(message.includes('EMPLOYEE_EVAL_REVISION_CONFLICT')||error?.code==='40001')return 'The record changed elsewhere. Review the refreshed record before saving again.';
 if(message.includes('EMPLOYEE_EVAL_DIRECT_REPORTS_PRESENT'))return 'Reassign active direct reports before deactivating this employee.';
 if(/EMPLOYEE_EVAL_(SUPERVISOR_CYCLE|INVALID_SUPERVISOR)/.test(message))return 'The selected supervisor is no longer valid.';
 if(error?.code==='23505'||/duplicate key|unique constraint/i.test(message))return 'That directory identifier or email is already registered.';
 return 'The save was not confirmed. Inspect the directory before attempting it again.';
}
