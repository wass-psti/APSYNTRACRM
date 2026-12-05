// Only document functionality available in this application; do not describe pending features as implemented.
import {activeCatalogVersion,NEXT_CATALOG_VERSION} from '../domain/versioned-criteria-candidate.js';
export function showEvaluationManual(container,onClose,settings){
 const activated=activeCatalogVersion(settings)===NEXT_CATALOG_VERSION;
 const doc=container.ownerDocument;
 const add=(parent,tag,text)=>{const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;};
 container.replaceChildren();container.hidden=false;
 add(container,'h2','Employee Evaluation user manual');
 add(container,'p','Employee Evaluation System · Guide for all users');
 const sections=[
 ['Overview','Employee Evaluation supports role-specific performance assessment using the current approved period and versioned criteria. The operational roster, criteria and historical scores are authoritative; the application does not invent ratings.'],
 ['User Roles','Employees see personal history. Supervisors see their assigned team and personal history. Management has the existing directory, GM, configuration and reporting controls.'],
 ['Getting Started','Open Employee Evaluation in Work Management. Search and filter the directory by recorded department or current Teams membership. Current organizational assignments are maintained in Teams; recorded DDA/evaluation departments determine supported assessment criteria. Refresh to recognize changes.'],
 ['Evaluations','Select an eligible employee during an open configured period. Complete the 10 Staff or 15 Leadership'+(activated?' or 7 Quick':'')+' ratings (integers 1–5), review the live preview, save a draft or submit. Review, return, resubmit and finalize using the existing role-scoped controls. V3.0 scores are arithmetic means; legacy weighted scores stay separate. Reports preserve original criteria and employee snapshots. Filter and export completed history using the existing PDF controls.'],
 ['Supervisor Guide','A signed-in supervisor opens their own team dashboard directly and can review assigned employees, filter All/Pending/Evaluated, export the selected roster, and view separate personal history. Management can select a supervisor, open that team, and use Switch or Back to return. Current Teams membership alone does not grant evaluation authority.'],
 ['GM Dashboard','The management GM view contains supervisors only. Review approved Leadership criteria, completed leadership reports and existing evaluation actions when the period allows. Pending scores remain unrated.'],
 ['HR/Admin','Existing administrators can enroll verified personnel, edit employee details, stage recorded department assignments, assign supervisors, and change participation. Duplicate review does not merge or delete records. CSV import uses exact registered person IDs, previews eligible rows and confirms only explicit enrollment. Batches stop on a failed or unconfirmed change. HR Analytics uses separate scoring generations and period filters. Employee averages are weighted equally.'],
 ['Settings','Use Eval Period or Configuration to review and explicitly save the evaluation window and dates. Closed prevents evaluation writes. Readiness identifies missing or unsupported recorded departments and supervisor relationships without changing them. Safe idle synchronization refreshes the authorized directory, and Refresh retrieves changes immediately. Active editors and downloads are not interrupted.'],
 ['FAQ & Support','If mapping or access is unavailable, confirm the workspace and existing enrollment. Refresh after a revision conflict. '+(activated?'Quick and IT Staff use approved replacement catalogs. ':'Replacement Quick and IT catalogs await server activation. ')+'Legacy roster import remains separate. Profile photos appear only for existing verified account links and permitted photo references; otherwise initials appear. Do not substitute an unrelated assessment.']

 ];
 const toolbar=add(container,'div','');toolbar.className='ee-editor-actions';
 const download=add(toolbar,'button','Download PDF');download.type='button';
 download.addEventListener('click',async()=>{download.disabled=true;try{const {downloadEvaluationManual}=await import('../services/report-pdf.js');await downloadEvaluationManual(sections,()=>container.isConnected&&download.isConnected);}catch{if(download.isConnected)download.textContent='Retry PDF';}finally{download.disabled=false;}});
 const tabs=add(container,'div','');tabs.className='ee-editor-actions ee-manual-tabs';tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Manual sections');
 const article=add(container,'section','');article.className='ee-manual-content';
 function show(index){article.replaceChildren();add(article,'h3',sections[index][0]);add(article,'p',sections[index][1]);[...tabs.children].forEach((node,i)=>node.setAttribute('aria-pressed',String(i===index)));}
 sections.forEach(([heading],index)=>{const button=add(tabs,'button',heading);button.type='button';button.addEventListener('click',()=>show(index));});
 show(0);
 const close=add(toolbar,'button','Close');close.type='button';close.addEventListener('click',onClose);
}
