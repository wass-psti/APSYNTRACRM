// Stage changes; existing revision-aware per-person RPCs remain authoritative.
export function showDepartmentAssignment(panel,snapshot,directory,{onClose,onSave}){
 const doc=panel.ownerDocument;
 const add=(parent,tag,text='',className='')=>{const el=doc.createElement(tag);el.textContent=text;el.className=className;parent.append(el);return el;};
 panel.replaceChildren();add(panel,'h2','Assign Employee Departments');
 add(panel,'p','Assign recorded evaluation departments. Current Teams memberships remain unchanged.');
 const rows=add(panel,'div'),fields=[];const counts=new Map();
 for(const employee of snapshot.employees.filter(row=>row.active)){
  const meta=directory.employees.find(row=>row.id===employee.id);if(!meta)continue;
  const initial=meta.departmentId||'';counts.set(initial,(counts.get(initial)||0)+1);
  const row=add(rows,'label','','ee-assignment-row');const who=add(row,'div');add(who,'strong',employee.name);add(who,'p',employee.email||'');
  const select=add(row,'select');select.setAttribute('aria-label','Department for '+employee.name);
  const empty=add(select,'option',initial?'Select department':'Unassigned');empty.value='';empty.disabled=true;
  for(const department of directory.departments){const option=add(select,'option',department.name);option.value=department.id;}
  select.value=initial;fields.push({employee,select,initial});
 }
 const distribution=add(panel,'section','','ee-report-section');add(distribution,'h3','Department Distribution');
 const chips=add(distribution,'div','','ee-chips');for(const [id,count] of counts)add(chips,'span',(directory.departments.find(d=>d.id===id)?.name||'Unassigned')+': '+count);
 panel.insertBefore(distribution,rows);
 const actions=add(panel,'div','','ee-editor-actions'),cancel=add(actions,'button','Cancel'),save=add(actions,'button','Save Departments','ee-primary');cancel.type=save.type='button';save.disabled=true;
 const changes=()=>fields.filter(f=>f.select.value&&f.select.value!==f.initial).map(f=>({id:f.employee.id,revision:f.employee.revision,departmentId:f.select.value}));
 for(const field of fields)field.select.addEventListener('change',()=>{save.disabled=!changes().length;});
 cancel.addEventListener('click',onClose);
 save.addEventListener('click',async()=>{const selected=changes();if(!selected.length)return;for(const el of panel.querySelectorAll('button,select'))el.disabled=true;await onSave(selected);});
}
