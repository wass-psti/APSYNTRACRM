import {evaluationAnalytics,scoringSelections} from '../domain/analytics.js';
import {organizationOptions} from '../domain/organization.js';
import {activeEmployees} from '../domain/directory.js';
import {CATALOG_VERSION} from '../domain/criteria.js';

export function showAnalytics(container,snapshot){
 container.replaceChildren();
 if(snapshot.scope!=='management')return;
 const doc=container.ownerDocument;
 const add=(parent,tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=String(text);parent.append(el);return el;};
 const panel=add(container,'section');panel.className='ee-panel';
 add(panel,'h2','HR analytics');
 add(panel,'p','Current employee headcount and completed, persisted assessments. Each employee contributes one mean to the overall average. Frameworks and criteria versions are never combined.');
 const tools=add(panel,'div');tools.className='ee-filters';
 const select=(label,items)=>{const el=add(add(tools,'label',label),'select');for(const item of items){const op=add(el,'option',item.label);op.value=item.value;}return el;};
 const defaultScore={key:JSON.stringify(['staff-v3',CATALOG_VERSION]),name:'staff-v3 · '+CATALOG_VERSION,framework:'staff-v3',version:CATALOG_VERSION};
 const choices=new Map([[defaultScore.key,defaultScore],...scoringSelections(snapshot).map(item=>[item.key,item])]);
 const score=select('Scoring framework and version',[...choices.values()].map(item=>({value:item.key,label:item.name})));
 const periods=[...new Set(snapshot.evaluations.map(row=>row.period).filter(Boolean))].sort();
 const period=select('Analytics period',[{value:'',label:'All recorded periods'},...periods.map(value=>({value,label:value}))]);
 const org=organizationOptions(activeEmployees(snapshot));
 const team=select('Analytics organizational team',[{value:'',label:'All organizational teams'},...org.teams.map(item=>({value:item.value,label:item.label}))]);
 const department=select('Analytics organizational department',[{value:'',label:'All organizational departments'},...org.departments.map(item=>({value:item.value,label:item.label}))]);
 const results=add(panel,'div');results.dataset.eeAnalyticsResults='';
 function chart(label,items,max,format,{donut=false}={}){

  const section=add(results,'section');section.className='ee-panel';
  add(section,'h2',label);
  if(!items.length)add(section,'p','No data available for this selection.');
  if(donut&&items.some(item=>item.value>0)){
   const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg');
   svg.setAttribute('viewBox','0 0 120 120');svg.setAttribute('class','ee-analytics-donut');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);
   const colors=['#2563eb','#0f766e','#d97706','#7c3aed','#dc2626','#64748b','#0891b2','#4d7c0f'];
   const total=items.reduce((sum,item)=>sum+item.value,0),circumference=2*Math.PI*43;
   let offset=0;
   for(const [index,item] of items.entries()){
    if(item.value<=0)continue;
    const arc=doc.createElementNS(ns,'circle'),length=circumference*item.value/total;
    for(const [key,value] of Object.entries({cx:60,cy:60,r:43,fill:'none',stroke:colors[index%colors.length],'stroke-width':17,'stroke-dasharray':length+' '+circumference,'stroke-dashoffset':-offset,transform:'rotate(-90 60 60)'}))arc.setAttribute(key,String(value));
    const caption=doc.createElementNS(ns,'title');caption.textContent=item.name+': '+format(item);arc.append(caption);svg.append(arc);offset+=length;
   }
   section.append(svg);
  }
  for(const item of items){
   const row=add(section,'div');row.className='ee-analytics-bar';
   add(row,'span',item.name);const meter=add(row,'meter');meter.min=0;meter.max=Math.max(max,1);meter.value=item.value;meter.setAttribute('aria-label',item.name+' '+format(item));
   add(row,'strong',format(item));
  }
 }
 function draw(){
  const selection=choices.get(score.value);
  const report=evaluationAnalytics(snapshot,{...selection,period:period.value,team:team.value,department:department.value});
  results.replaceChildren();
  const metrics=add(results,'div');metrics.className='ee-metrics';
  for(const [label,value] of [['Active employees',report.active],['Evaluated',report.evaluated],['Pending',report.pending],['Employee-weighted mean',report.average===null?'—':report.average.toFixed(2)]]){
   const card=add(metrics,'div');card.className='ee-metric';add(card,'span',label);add(card,'strong',value);
  }
  chart('Current recorded department distribution',report.departments.map(row=>({...row,value:row.count})),report.active,row=>row.count+' · '+row.percentage.toFixed(1)+'%',{donut:true});
  chart('Performance classification distribution',report.classifications.map(row=>({...row,value:row.count})),report.active,row=>String(row.count),{donut:true});
  chart('Historical department average scores',report.departmentScores.map(row=>({...row,value:row.average})),5,row=>row.average.toFixed(2)+' · '+row.count+' employees');
  add(results,'p','Historical department scores use the stored department at evaluation time. Current team selections describe the present roster, not historical team membership. Pending employees are not included in score averages.');
 }
 for(const el of [score,period,team,department])el.addEventListener('change',draw);
 draw();
}
