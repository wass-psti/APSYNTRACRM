import {staffCatalogStatus} from '../domain/readiness.js';
import {organizationLabel} from '../domain/organization.js';
import {activeCatalogVersion,NEXT_CATALOG_VERSION,frameworksForVersion,getVersionedCriteria,frameworkLabel} from '../domain/versioned-criteria-candidate.js';
import {calculateScore,classifyScore} from '../domain/scoring.js';

// Native form; server owns the persisted score and snapshots.
export function showEvaluationEditor(panel,employee,settings,existing,onSave,onClose,preferredFramework=null){
 const doc=panel.ownerDocument;
 const version=existing?.criteria_version??activeCatalogVersion(settings);
 const staffCriteria=getVersionedCriteria(version,'staff-v3',employee.dda_department_id);
 const fixedFramework=Boolean(existing||(version===NEXT_CATALOG_VERSION&&preferredFramework));
 const add=(parent,tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;parent.append(el);return el;};
 panel.replaceChildren();panel.hidden=false;
 add(panel,'h2','Evaluate '+employee.name);
 add(panel,'p',settings.active_period+' · '+settings.evaluation_window);
 if(organizationLabel(employee)){
  add(panel,'p',organizationLabel(employee));
  add(panel,'p','Current organizational context only. Assessment criteria and saved historical department remain based on the evaluation record.');
 }
 if(!existing&&preferredFramework==='staff-v3'&&!staffCriteria){
  add(panel,'p','Staff Evaluation is unavailable: '+staffCatalogStatus(employee,settings).label+'. No alternate assessment is selected automatically.');
  const close=add(panel,'button','Close');close.type='button';close.addEventListener('click',onClose);return;
 }
 if(!existing&&!staffCriteria)add(panel,'p','Staff Evaluation is unavailable: '+staffCatalogStatus(employee,settings).label+'.');
 const form=add(panel,'form');const frameworkLabel=add(form,'label','Assessment framework');
 const framework=add(frameworkLabel,'select');
 for(const value of frameworksForVersion(version)){
  if(fixedFramework&&value!==(existing?.framework_key??preferredFramework))continue;
  if(value==='staff-v3'&&!existing&&!staffCriteria)continue;
  const option=add(framework,'option',frameworkLabel(value)+' Evaluation');option.value=value;
 }
 if(existing){framework.value=existing.framework_key;framework.disabled=true;}
 else if(preferredFramework&&[...framework.options].some(option=>option.value===preferredFramework))framework.value=preferredFramework;
 framework.disabled=fixedFramework;
 const criteriaArea=add(form,'section');const preview=add(form,'p');preview.setAttribute('aria-live','polite');
 const controls=new Map();let catalog=[];
 function ratings(){return Object.fromEntries([...controls].filter(([,el])=>el.value!=='').map(([id,el])=>[id,Number(el.value)]));}
 function updatePreview(){
  const values=ratings();
  preview.textContent=Object.keys(values).length+' / '+catalog.length+' rated';
  if(catalog.length&&Object.keys(values).length===catalog.length){
   const score=calculateScore(framework.value,catalog.map(item=>values[item.id]));
   preview.textContent+=' · Preview: '+score.toFixed(2)+' · '+classifyScore(score);
  }
 }
 function renderCriteria(){
  criteriaArea.replaceChildren();controls.clear();
  catalog=existing?.criteria_snapshot??getVersionedCriteria(version,framework.value,employee.dda_department_id)??[];
  for(const item of catalog){
   const group=add(criteriaArea,'fieldset');add(group,'legend',item.title);
   if(item.description)add(group,'p',item.description);
   const label=add(group,'label','Rating (1–5)');const select=add(label,'select');
   for(const value of ['','1','2','3','4','5']){const option=add(select,'option',value||'Not rated');option.value=value;}
   select.value=String(existing?.ratings?.[item.id]??'');controls.set(item.id,select);
   select.addEventListener('change',updatePreview);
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
