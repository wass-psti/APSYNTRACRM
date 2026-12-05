// Only document functionality available in this application; do not describe pending features as implemented.
import {activeCatalogVersion,NEXT_CATALOG_VERSION} from '../domain/versioned-criteria-candidate.js';
export function showEvaluationManual(container,onClose,settings){
 const activated=activeCatalogVersion(settings)===NEXT_CATALOG_VERSION;
 const doc=container.ownerDocument;
 const add=(parent,tag,text)=>{const node=doc.createElement(tag);node.textContent=text;parent.append(node);return node;};
 container.replaceChildren();container.hidden=false;
 add(container,'h2','Employee Evaluation user manual');
 const sections=[
 ['Directory and Teams','Use Employee Directory, search, recorded department, organizational team and organizational department filters. Team membership and the current organizational department are maintained in Teams. The recorded DDA/evaluation department determines supported assessment criteria. Refresh to recognize reassignment.'],
 ['Personnel and departments','Authorized administrators can enroll verified registered personnel, edit employee information, assign recorded departments, assign supervisors, and deactivate or reactivate participation. Duplicate review identifies possible conflicts; names alone do not establish identity. Import registered personnel accepts a one-column person_id CSV, previews eligible rows and explicitly enrolls only verified existing accounts. Each write is checked before the next; partial results are reported and a failed batch stops. No automatic merge, deletion or enrollment is performed.'],
 ['Assessment workflow','Open a configured period, select an eligible employee, complete the 10 staff or 15 leadership'+(activated?' or 7 Quick':'')+' ratings (integers 1–5), save a draft or submit. Review, return, resubmit and finalize using the existing role-scoped controls. Current Teams membership does not grant evaluation authority.'],
 ['Scoring and history','V3.0 scores are arithmetic means. Legacy weighted records are kept separate. Filter history by framework, historical department, evaluator and Philippine calendar dates. Export filtered history as a PDF with all selected completed records and stored criterion details. Historical snapshots are not overwritten when a person moves teams or departments.'],
 ['Analytics and reports','Management can open HR Analytics, choose a scoring generation and period, and filter by current organization. Employee averages are weighted equally. Export selected roster PDFs or completed individual evaluation PDFs. Reports use persisted records; a missing score is not zero.'],
 ['Period and synchronization','Use Configuration to review and save the evaluation period. Evaluation readiness identifies missing recorded departments, unsupported catalogs and supervisor relationships; it never changes them automatically. The visible idle directory checks periodically when it is safe to do so, keeps unchanged content in place, and shows confirmed changes to the current authorized snapshot. Open editors, history, downloads and other views are not interrupted. Use Refresh to retrieve changes immediately. Recent activity and notices shows current-session confirmations and, for management, the existing persisted activity records.'],
 ['Troubleshooting and known limitations','If mapping or authorization is unavailable, confirm the Work Management workspace and existing application enrollment. Refresh after a revision conflict. '+(activated?'Quick and IT Staff catalogs use approved replacement definitions. ':'The replacement Quick and IT catalogs await server activation. ')+'Full legacy roster import and profile-image management remain pending. Do not use another assessment as a substitute.']
 ];
 for(const [heading,body] of sections){add(container,'h3',heading);add(container,'p',body);}
 const close=add(container,'button','Close');close.type='button';close.addEventListener('click',onClose);
}
