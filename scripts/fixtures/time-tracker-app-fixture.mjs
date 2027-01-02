/** The real CRM entry on TimeTracker with invented, workspace-signed attendance.
 * Builds on board-app-fixture.mjs: no live credentials, network or production data. */
import {openBoardApp} from './board-app-fixture.mjs';
import {WORK_MANAGEMENT_BOARD_IDS} from '../../frontend/workspace-application-ownership.js';
const boardId=WORK_MANAGEMENT_BOARD_IDS.timetracker,HOUR=36e5,PHT=8*HOUR;
const missing={status:404,body:{code:'PGRST202',message:'Could not find the function'}};
export async function openTimeTrackerApp(browser,{role='HR',active=true,view='',hash=null,setup=null,rpcReply=null,pins=[],...options}={}){
 const now=Date.now(),day=Math.floor((now+PHT)/864e5)*864e5-PHT,at=(d,h)=>new Date(day+d*864e5+h*HOUR).toISOString();
 const team=[];let records=[],ot=[];
 return openBoardApp(browser,{...options,hash:hash??'/time-tracker'+(view?'/view/'+view:''),
  setup:async app=>{
   const names=['Fixture Owner','Ann Cruz','Ben Santos','Carla Reyes','Dan Lim','Ella Gomez','Franco Uy'];
   team.push(...names.map((display_name,i)=>({id:i?app.id(20+i):app.actor,display_name,status:'active',module_role:i?'Employee':role})));
   const places=['Office-Base Duty','Local Field Works','Out of Town Assignment'];
   const entry=(person,d,start,end,place)=>({id:app.id(1000+person*50-d),ownerId:'cloud:'+team[person].id,
    clockIn:{timestamp:at(d,start),location:places[place],department:['Engineering','HR','Sales and Marketing'][person%3],geo:{status:'captured',latitude:10.3,longitude:123.9,accuracy:9}},
    clockOut:end===null?null:{timestamp:at(d,end),location:places[place],geo:{status:'captured',latitude:10.3,longitude:123.9,accuracy:9}}});
   for(let d=-9;d<0;d++)for(let p=0;p<team.length;p++)if((p+d)%5)records.push(entry(p,d,8+(p%3)*.4,17+(p%3)*.4,(p+9+d)%3));
   const hour=(now-day)/HOUR,start=Math.max(.01,Math.min(8,hour-1.5));
   if(active)records.push(entry(0,0,start,null,0));
   for(let p=1;p<5;p++)records.push(entry(p,0,Math.max(.01,start-.2+p*.05),p===2?start+.5:null,p%3));
   ot=['Submitted','Approved','Rejected','Submitted'].map((status,i)=>({id:app.id(900+i),ownerId:'cloud:'+team[i].id,name:team[i].display_name,date:at(-i,12).slice(0,10),status,otPolicy:'duration-v1',durationMinutes:120+i*30,task:'Month-end checks and client handover',submittedAt:at(-i,18),decidedAt:status==='Submitted'?null:at(-i,20),reviewerName:status==='Submitted'?'':'Ann Cruz',canWithdraw:i===0,canReviewOt:true,canReviewDuration:true}));
   await setup?.(app);
  },
  rpcReply:async call=>{
   const own=await rpcReply?.(call);if(own!==undefined)return own;
   const {rpc,args,app}=call,sign={actorId:app.actor,workspaceId:app.workspaceId,boardId};
   const ttBoard={id:boardId,workspace_id:app.workspaceId,name:'TimeTracker Attendance',description:'[APSYNTRA:MODULE:timetracker:v1]',status:'active',archived_at:null,trashed_at:null,item_count:0,created_at:app.board.created_at,updated_at:app.board.updated_at};
   const value=JSON.stringify({version:1,records});
   if(rpc==='apsyntra_favorite_set'||rpc==='apsyntra_favorites_read'){
    if(!pins)return missing;
    if(args.p_ref){pins=pins.filter(ref=>ref!==args.p_ref);if(args.p_pinned)pins.push(args.p_ref);}
    return {contract:'apsyntra-favorites-v1',workspaceId:app.workspaceId,userId:app.actor,items:pins};
   }
   switch(rpc){
    case 'wm_list_boards':return args.p_status==='active'?[app.board,ttBoard]:[];
    case 'native_application_board_context':return {contract:'native-app-board-v1',moduleId:args.p_module_id,userId:app.actor,workspaceId:app.workspaceId,role,board:ttBoard,columns:[],groups:[]};
    case 'has_module_access':return true;
    case 'list_module_directory':return team;
    case 'timetracker_native_state_pair_v1':return [{state_key:'timetracker.attendance.v1',scope:'shared',revision:4,value}];
    case 'timetracker_clock_snapshot':return {contract:'tt-clock-snapshot-1',...sign,stateKey:'timetracker.attendance.v1',scope:'shared',rowFound:true,revision:4,updatedAt:at(0,0),value};
    case 'timetracker_attendance_capabilities':return {mode:'ACTIVE',contract:'tt-attendance-1',canClock:true,...sign};
    case 'timetracker_ot_snapshot':return {mode:'ACTIVE',...sign,scope:'AUTHORIZED_WORKSPACE_TEAM',bootstrapApprover:false,durationOtContract:'tt-duration-ot-1',durationOtApprover:true,durationOtHrApprover:true,rows:ot};
    case 'timetracker_auto_clockout_snapshot':return {mode:'ACTIVE',contract:'tt-auto-clockout-1',...sign,session:null};
    case 'timetracker_employee_department_for_clock':return {contract:'tt-department-1',...sign,department:'Engineering'};
   }
   if(rpc?.startsWith('timetracker_'))return missing;
  }});
}
