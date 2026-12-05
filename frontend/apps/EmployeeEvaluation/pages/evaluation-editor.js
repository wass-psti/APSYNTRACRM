import {staffCatalogStatus} from '../domain/readiness.js';
import {staffCatalogStatus} from '../domain/readiness.js';
import {organizationLabel} from '../domain/organization.js';
import {activeCatalogVersion,NEXT_CATALOG_VERSION,frameworksForVersion,getVersionedCriteria,frameworkLabel} from '../domain/versioned-criteria-candidate.js';
import {calculateScore,classifyScore} from '../domain/scoring.js';

// Native form; server owns the persisted score and snapshots.
export function showEvaluationEditor(panel,employee,settings,existing,onSave,onClose,preferredFramework=null){
 const doc=panel.ownerDocument;
 const version=existing?.criteria_version??activeCatalogVersion(settings);
 const staffCriteria=getVersionedCriteria(version,'staff-v3',employee.dda_department_id);
 const staffStatus=staffCatalogStatus(employee,settings);
 const fixedFramework=Boolean(existing||(version===NEXT_CATALOG_VERSION&&preferredFramework));
 const add=(parent,tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
 panel.replaceChildren();panel.hidden=false;
 add(panel,'h2','Evaluate '+employee.name);
 add(panel,'p',settings.active_period+' · '+settings.evaluation_window);
 if(organizationLabel(employee)){
  const details=add(panel,'details');add(details,'summary','Employee details');
  add(details,'p',organizationLabel(employee));
 }
 if(!existing&&!staffCriteria){
  const message=staffStatus.key==='excluded'
   ?'Staff Evaluation is excluded for General Administration by approved policy. Quick and Leadership remain available under existing evaluation eligibility.'
   :'Staff Evaluation is unavailable: '+staffStatus.label+'. No alternate assessment is selected automatically.';
  add(panel,'p',message);
  if(preferredFramework==='staff-v3'){
   const close=add(panel,'button','Close');close.type='button';close.addEventListener('click',onClose);return;
  }
 }
 const form=add(panel,'form');const frameworkField=add(form,'label','Assessment framework');
 const framework=add(frameworkField,'select');
 for(const value of frameworksForVersion(version)){
  if(fixedFramework&&value!==(existing?.framework_key??preferredFramework))continue;
  if(value==='staff-v3'&&!existing&&!staffCriteria)continue;
  const option=add(framework,'option',frameworkLabel(value)+' Evaluation');option.value=value;
 }
 if(existing){framework.value=existing.framework_key;framework.disabled=true;}
 else if(preferredFramework&&[...framework.options].some(option=>option.value===preferredFramework))framework.value=preferredFramework;
 framework.disabled=fixedFramework;
 const preview=add(form,'p');preview.className='ee-rating-preview';preview.setAttribute('aria-live','polite');
 const tabs=add(form,'div');tabs.className='ee-editor-actions ee-rating-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Criteria groups');
 const criteriaArea=add(form,'section');
 const controls=new Map();let catalog=[];
 function ratings(){return Object.fromEntries([...controls].filter(([,el])=>el.value!=='').map(([id,el])=>[id,Number(el.value)]));}
 function updatePreview(){
  const values=ratings();
  const entered=Object.values(values);
  const average=entered.length?entered.reduce((sum,value)=>sum+value,0)/entered.length:0;
  preview.textContent='Current average: '+average.toFixed(2)+' / 5.0 · Progress: '+entered.length+' / '+catalog.length;
  if(catalog.length&&Object.keys(values).length===catalog.length){
   const score=calculateScore(framework.value,catalog.map(item=>values[item.id]));
   preview.textContent+=' · Preview: '+score.toFixed(2)+' · '+classifyScore(score);
  }
 }
 function renderCriteria(){
  criteriaArea.replaceChildren();tabs.replaceChildren();controls.clear();
  catalog=existing?.criteria_snapshot??getVersionedCriteria(version,framework.value,employee.dda_department_id)??[];
  const sections=[];
  const titles=framework.value==='staff-v3'?['Core Competencies (1–5)','Company-Wide Factors (6–10)']:['Assessment criteria'];
  titles.forEach((title,index)=>{const section=add(criteriaArea,'section');section.hidden=index!==0;sections.push(section);const button=add(tabs,'button',title);button.type='button';button.setAttribute('aria-pressed',String(index===0));button.addEventListener('click',()=>{sections.forEach((node,i)=>node.hidden=i!==index);[...tabs.children].forEach((node,i)=>node.setAttribute('aria-pressed',String(i===index)));});});
  for(const [index,item] of catalog.entries()){
   const group=add(sections[framework.value==='staff-v3'&&index>=5?1:0],'fieldset');group.className='ee-rating-card';add(group,'legend',(index+1)+'. '+item.title);
   if(item.description){const detail=add(group,'details');add(detail,'summary','Show Evaluation Details');add(detail,'p',item.description);}
   const label=add(group,'label','Rating (1–5)');const select=add(label,'select');
   for(const value of ['','1','2','3','4','5']){const option=add(select,'option',value||'Not rated');option.value=value;}
   select.value=String(existing?.ratings?.[item.id]??'');controls.set(item.id,select);
   const stars=add(group,'div');stars.className='ee-rating-stars';stars.setAttribute('role','group');stars.setAttribute('aria-label',item.title);
   const rating=add(group,'span');rating.className='ee-rating-value';
   const buttons=[];
   function paint(){
    const value=Number(select.value||0);rating.textContent=value+' / 5';
    buttons.forEach((button,i)=>{button.dataset.filled=String(i<value);button.setAttribute('aria-pressed',String(i+1===value));});
    updatePreview();
   }
   for(let value=1;value<=5;value++){
    const star=add(stars,'button','★');star.type='button';star.setAttribute('aria-label','Rate '+item.title+' '+value+' of 5');buttons.push(star);
    star.addEventListener('click',()=>{select.value=String(value);paint();});
   }
   label.className='ee-rating-select';paint();select.addEventListener('change',paint);
  }
  updatePreview();
 }
 framework.addEventListener('change',renderCriteria);renderCriteria();
 const remarks={};
 for(const [key,label] of [['comments','Comments'],['strengths','Strengths'],['improvements','Areas for improvement']]){
  const input=add(add(form,'label',label),'textarea');input.value=existing?.[key]??'';input.maxLength=10000;remarks[key]=input;
 }
 const recommendation=add(add(form,'label','Recommendation'),'select');
 for(const value of ['','Promote','Retain','Develop','Monitor','Action Required']){const option=add(recommendation,'option',value||'Select recommendation');option.value=value;}
 recommendation.value=existing?.recommendation??'';
 const feedback=add(form,'p');feedback.setAttribute('role','status');
 const actions=add(form,'div');actions.className='ee-editor-actions';
 let busy=false;
 const buttons=[];
 for(const [status,label] of [['Draft','Save draft'],['Submitted','Submit evaluation']]){
  const button=add(actions,'button',label);button.type='button';buttons.push(button);
  button.addEventListener('click',async()=>{
   if(busy)return;
   const fields={frameworkKey:framework.value,status,ratings:ratings(),recommendation:recommendation.value};
   for(const [key,input] of Object.entries(remarks))fields[key]=input.value;
   if(status==='Submitted'&&(Object.keys(fields.ratings).length!==catalog.length||fields.comments.trim().length<20||fields.strengths.trim().length<10||fields.improvements.trim().length<10||!fields.recommendation)){
    feedback.textContent='Complete every rating, comments (20 characters), strengths and improvements (10 each), and recommendation.';return;
   }
   busy=true;for(const el of form.elements)el.disabled=true;
   try{await onSave(fields);}catch(error){feedback.textContent=error?.message||'Evaluation save not confirmed.';}
   finally{busy=false;for(const el of form.elements)el.disabled=false;framework.disabled=fixedFramework;}
  });
 }
 const close=add(actions,'button','Cancel');close.type='button';close.addEventListener('click',()=>{if(!busy)onClose();});
 form.addEventListener('submit',event=>event.preventDefault());
}
