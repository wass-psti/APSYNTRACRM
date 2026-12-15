/** Canonical sidebar selection from the current route, not stale view flags.
 * This is presentation-only; route resolution and authorization remain in the host.
 */
import {PROJECT_LEADS_ENABLED} from "./apps/ProjectLeads/registration.js";
const PRIMARY_ROUTES=new Set([
 ...(PROJECT_LEADS_ENABLED?["project-leads"]:[]),
 'overview','boards','fm1','time-tracker','fund-tracker','fueltrack','fueltrans','tradelink','talkbox',
 'paseo','order-intake','material-sourcing','tool-traceability','employee-evaluation','daily-department-activity','intracom','inventory','chatroom','foundation','security','native-application-access','user-role-management','settings','acceptance'
]);
export function sidebarActiveRoute(hash,{
 tradelinkBoardId='',fundTrackerBoardId='',fueltrackBoardId='',
 timeTrackerBoardId='',materialSourcingBoardId='',employeeEvaluationBoardId='',recentBoardIds=[]
}={}){
 const path=String(hash||'#/overview').split('?')[0];
 const [section,boardId,tab]=path.replace(/^#\/?/,'').split('/');
 if(section==='boards'&&boardId){
  if(boardId===materialSourcingBoardId)return 'material-sourcing';
  if(boardId===employeeEvaluationBoardId)return 'employee-evaluation';
  if(boardId===tradelinkBoardId)return 'tradelink';
  if(boardId===fundTrackerBoardId&&tab==='finance')return 'fund-tracker';
  if(boardId===fueltrackBoardId&&tab==='fueltrack')return 'fueltrack';
  if(boardId===timeTrackerBoardId&&tab==='attendance')return 'time-tracker';
  return recentBoardIds.includes(boardId)?'recent:'+boardId:'';
 }
 return PRIMARY_ROUTES.has(section)?section:'';
}
