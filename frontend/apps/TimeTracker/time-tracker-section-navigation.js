/** Existing TimeTracker section labels and bookmarkable view routes. */
export const TIME_TRACKER_NAV=Object.freeze([
 ['overview','Overview'],['clock','Clock'],['employees','Employees'],['log','Log'],
 ['ot','OT'],['leave','Leave Manager'],['reports','Reports'],['calendar','Calendar'],
 ['hours','My Hours'],['team','Team'],['monitor','Monitor'],['gps','GPS']
].map(Object.freeze));
const timeTrackerSectionKeys=new Set(TIME_TRACKER_NAV.map(([key])=>key));

export function timeTrackerNavigationSections({team=false,gps=false,employees=false,leave=false}={}){
 return TIME_TRACKER_NAV.filter(([key])=>
  (key!=='team'||team===true)&&(key!=='gps'||gps===true)&&
  (key!=='employees'||employees===true)&&(key!=='leave'||leave===true));
}

export function timeTrackerSectionHref(section){
 return timeTrackerSectionKeys.has(section)?'#/time-tracker/view/'+section:'#/time-tracker';
}

export function parseTimeTrackerSectionRoute(hash){
 const match=String(hash||'').match(/^#\/time-tracker\/view\/([a-z]+)$/);
 return match&&timeTrackerSectionKeys.has(match[1])?match[1]:null;
}
