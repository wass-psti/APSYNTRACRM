// Render the existing authorized report projection, without recomputing stored scores.
export function showEvaluationReport(panel,report,onExport,onClose){
 const doc=panel.ownerDocument;
 const add=(parent,tag,text='',className='')=>{const el=doc.createElement(tag);el.textContent=text;el.className=className;parent.append(el);return el;};
 panel.replaceChildren();panel.hidden=false;
 const header=add(panel,'header','','ee-reference-header');add(header,'h2','Evaluation Report');
 const exportButton=add(header,'button','Export PDF','ee-primary');exportButton.type='button';exportButton.addEventListener('click',()=>onExport(exportButton));
 const identity=add(panel,'section','','ee-report-section');add(identity,'h2',report.employee.name);add(identity,'p',report.employee.department);
 const all=report.groups.flatMap(group=>group.records);
 const summary=add(panel,'section','','ee-report-section');add(summary,'h2','Performance Summary');
 const metrics=add(summary,'div','','ee-metrics');
 for(const [label,value] of [['Overall score',report.groups.length===1?report.groups[0].average?.toFixed(2)??'—':'Separate frameworks'],['Total evaluations',String(all.length)],['Latest evaluation',report.groups.length===1?all[0]?.date||'Not evaluated':'See framework history']]){
  const item=add(metrics,'div','','ee-metric');add(item,'span',label);add(item,'strong',value);
 }
 for(const group of report.groups){
  const section=add(panel,'section','','ee-report-section');add(section,'h2',group.framework+' · '+group.version);
  const latest=group.records[0];
  if(latest){
   add(section,'h3','Latest Evaluation Details');add(section,'p','Evaluated by '+latest.evaluator+' · '+latest.date+' · '+latest.classification);
   add(section,'h3','Performance Ratings');const ratings=add(section,'div','','ee-report-ratings');
   for(const criterion of latest.criteria){const row=add(ratings,'p');add(row,'span',criterion.title);add(row,'strong',String(criterion.rating)+' / 5');}
   if(!latest.criteria.length)add(section,'p','Historical criteria unavailable.');
  }
  add(section,'h3','Evaluation History · '+group.records.length+' records');
  for(const record of group.records){const item=add(section,'details','','ee-history');add(item,'summary',record.date+' · '+record.score.toFixed(2)+' · '+record.status);add(item,'p',record.evaluator+' · '+record.department+' · '+record.period);for(const criterion of record.criteria)add(item,'p',criterion.title+': '+criterion.rating);for(const [key,value] of record.remarks)add(item,'p',key.replaceAll('_',' ')+': '+value);}
 }
 const actions=add(panel,'div','','ee-editor-actions');const close=add(actions,'button','Close');close.type='button';close.addEventListener('click',onClose);
}

// The approved leadership criteria can be reviewed before any evaluation exists.
// This is a catalog preview, not a historical assessment or fabricated score.
export function showLeadershipCriteria(panel,name,criteria,onClose){
 const doc=panel.ownerDocument;
 const add=(parent,tag,text='',className='')=>{const el=doc.createElement(tag);el.textContent=text;el.className=className;parent.append(el);return el;};
 panel.replaceChildren();panel.hidden=false;
 const header=add(panel,'header','','ee-reference-header');add(header,'h2','Criteria Report');
 const download=add(header,'button','Export PDF','ee-primary');download.type='button';
 add(panel,'p',name+' · Leadership assessment · Not evaluated');
 add(panel,'p','Current approved criteria. No completed leadership evaluation is available.');
 const section=add(panel,'section','','ee-report-section');add(section,'h3','Leadership criteria');
 for(const [index,criterion] of criteria.entries()){
  const detail=add(section,'details','','ee-history');add(detail,'summary',(index+1)+'. '+criterion.title);
  if(criterion.description)add(detail,'p',criterion.description);
 }
 const actions=add(panel,'div','','ee-editor-actions');const close=add(actions,'button','Close');close.type='button';close.addEventListener('click',onClose);
 download.addEventListener('click',async()=>{
  download.disabled=true;
  try{
   const {downloadEvaluationManual}=await import('../services/report-pdf.js');
   const sections=[['Supervisor',name],['Assessment status','Not evaluated. Current approved criteria only; no historical rating.'],...criteria.map((item,i)=>[(i+1)+'. '+item.title,item.description||''])];
   await downloadEvaluationManual(sections,()=>panel.isConnected&&download.isConnected,{title:'Leadership Criteria Report',filename:'Leadership-Criteria-Report.pdf'});
  }catch{if(download.isConnected)download.textContent='Retry PDF';}
  finally{download.disabled=false;}
 });
}
