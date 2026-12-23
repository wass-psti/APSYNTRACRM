import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {FUELTRACK_V3_ID,fuelTrackV3ApplicationView} from "../fueltrack-v3-application.js";
const workspaceId="11111111-1111-4111-8111-111111111111";
const ids=["55555555-5555-4555-8555-555555555551","55555555-5555-4555-8555-555555555552","55555555-5555-4555-8555-555555555553","55555555-5555-4555-8555-555555555554"];
const ownerId="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const peerId="eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const detail={board:{id:FUELTRACK_V3_ID,name:"FuelTrack+ v3",status:"active",workspace_id:workspaceId,description:"[APSYNTRA:MODULE:fueltrack:v1] React migration acceptance."},items:[],columns:[],values:[]};
const rows=[
 {id:ids[0],kind:"vehicle",revision:1,state:"submitted",requested_by:peerId,requestor_name:"Approval Requestor",created_at:"2026-12-10T09:00:00Z",details:{plate:"G42 80H",purpose:"Site delivery"}},
 {id:ids[1],kind:"vehicle",revision:2,state:"approved",requested_by:ownerId,is_mine:true,requestor_name:"Fuel Attendant",created_at:"2026-12-10T09:10:00Z",details:{plate:"G42 80H",purpose:"Site delivery"}},
 {id:ids[2],kind:"container",revision:3,state:"refueling_done",requested_by:ownerId,is_mine:true,requestor_name:"Container Requestor",created_at:"2026-12-10T09:20:00Z",details:{containerCount:3,responsiblePerson:"Fuel Attendant"}},
 {id:ids[3],kind:"vehicle",revision:4,state:"completed",requested_by:ownerId,is_mine:true,requestor_name:"Completed Requestor",created_at:"2026-12-10T09:30:00Z",completed_at:"2026-12-10T10:00:00Z",details:{plate:"G42 80H"}}
];
const snapshot={status:"VERIFIED_READ",boardId:FUELTRACK_V3_ID,workspaceId,role:"Admin",rows,summary:{total:4,submitted:1,approved:1,rejected:0,refuelingDone:1,completed:1,totalAmount:1200,totalLiters:25,approvedToday:2,rejectedToday:0,decisionsToday:2,pendingCount:1,activeQueue:2,completedToday:1,overdueCount:0}};
const userOwnRows=rows.slice(1).map(row=>({...row,summary_only:false,is_mine:true}));
const peerCompleted={...rows[0],id:"77777777-7777-4777-8777-777777777777",state:"completed",revision:5,
 requested_by:peerId,is_mine:false,summary_only:true,completed_at:"2026-12-10T11:00:00Z",details:{}};
const peerActive={...rows[0],state:"approved",summary_only:true,is_mine:false,details:{}};
const userSnapshot={...snapshot,role:"User",rows:[peerActive,...userOwnRows,peerCompleted],myRows:userOwnRows,
 summary:{...snapshot.summary,total:5,submitted:0,approved:2,refuelingDone:1,completed:2,pendingCount:0,activeQueue:3,completedToday:2,overdueCount:0},
 personalSummary:{...snapshot.summary,total:3,submitted:0,approved:1,refuelingDone:1,completed:1,pendingCount:0,activeQueue:2,completedToday:1,overdueCount:0},
 sharedSummaryStatus:"VERIFIED_SHARED_SUMMARY_READ"};
const activity={snapshot:{status:"VERIFIED_READ",boardId:FUELTRACK_V3_ID,workspaceId,events:[{event_id:"event-02a-1",event_type:"request_approved",occurred_at:"2026-12-10T10:00:00Z",actor_name:"Fuel Manager",title:"Request approved",message:"Vehicle G42 80H",request_id:ids[1]}]},boardId:FUELTRACK_V3_ID,workspaceId,filters:{query:"",type:"all",expandedId:null},busy:false,error:""};
function screen(section,role="Admin"){return fuelTrackV3ApplicationView({detail,section,actorName:"React acceptance",backend:{snapshot:role==="User"?userSnapshot:snapshot,busy:false},activity});}
test("Approvals and LightFuels models preserve verified projections and existing action contracts",()=>{
 const approvals=screen("approvals");assert.equal(approvals.approvalsModel?.pendingCount,1);assert.equal(approvals.approvalsModel?.pending[0]?.id,ids[0]);assert.equal(approvals.approvalActionsEnabled,true);
 const light=screen("lightfuels");assert.equal(light.lightFuelsModel?.activeCount,2);assert.equal(light.lightFuelsModel?.queue.length,2);assert.equal(light.lightFuelsModel?.queue[0]?.status,"Awaiting Refueling");assert.equal(light.lightFuelsModel?.queue[1]?.status,"Refueling Done");assert.equal(light.lightFuelsModel?.recent[0]?.id,ids[3]);assert.equal(light.lightFuelsActionsEnabled,true);
});
test("React LightFuels selection and delete confirmation state reach the rendered screen",()=>{
 const callback=(requestId,checked)=>({requestId,checked});
 const selectedIds=[ids[1],ids[3]];
 const deleteConfirm={ids:[ids[1]]};
 const cleanupPaths=["fueltrack/receipts/qa-fixture.png"];
 const light=fuelTrackV3ApplicationView({detail,section:"lightfuels",
  backend:{snapshot,busy:false,deleteSelectedIds:selectedIds,deleteConfirm,deleteCleanupPaths:cleanupPaths},
  onDeleteSelectionChange:callback});
 assert.equal(light.onDeleteSelectionChange,callback);
 assert.deepEqual(light.deleteSelectedIds,selectedIds);
 assert.deepEqual(light.deleteConfirm,deleteConfirm);
 assert.deepEqual(light.deleteCleanupPaths,cleanupPaths);
 const app=readFileSync(new URL("../apps/FuelTrack/ui/FuelTrackApp.tsx",import.meta.url),"utf8");
 const component=readFileSync(new URL("../apps/FuelTrack/ui/components/FuelTrackLightFuels.tsx",import.meta.url),"utf8");
 assert.ok(app.includes("onSelectionChange={screen.onDeleteSelectionChange}"));
 assert.ok(app.includes("selectedIds={screen.deleteSelectedIds ?? []} deleteConfirm={screen.deleteConfirm ?? null}"));
 assert.ok(app.includes("cleanupPendingCount={screen.deleteCleanupPaths?.length ?? 0}"));
 assert.equal(component.split("checked={selectedIds.includes(r.id)}").length-1,2);
 assert.equal((component.match(/onChange=\{\(?event\)?\s*=>\s*onSelectionChange\?\.\(r\.id,\s*event\.currentTarget\.checked\)\}/g)||[]).length,2);
 assert.equal(component.split("data-ft3-react-delete-select=").length-1,2);
});
test("live React screen receives the complete deletion interaction state",()=>{
 const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
 const start=app.indexOf("const options={\n  detail:state.board,section:state.fuelTrackSection");
 assert.notEqual(start,-1,"live FuelTrack React screen builder must exist");
 const end=app.indexOf("fuelTrackReactScreen=fuelTrackV3ApplicationView(options)",start);
 assert.ok(end>start,"live FuelTrack React screen must be built from its options");
 const options=app.slice(start,end);
 assert.ok(options.includes("deleteSelectedIds:state.fuelTrackDeleteSelectedIds"));
 assert.ok(options.includes("deleteConfirm:state.fuelTrackDeleteConfirm"));
 assert.ok(options.includes("deleteCleanupPaths:state.fuelTrackDeleteCleanupPaths"));
});

test("deletion eligibility uses the verified board workspace and reconciles stale workspace before writes",()=>{
 const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
 assert.ok(app.includes("const workspaceId=state.board?.board?.workspace_id"));
 assert.ok(app.includes("snapshot.workspaceId!==workspaceId"));
 assert.ok(app.includes("state.context?.workspace_id!==ws"));
 assert.ok(app.includes("async function retryFuelTrackDeleteCleanup(){"));
 assert.ok(app.includes("FuelTrack workspace context changed. Reopening the current application context before receipt cleanup."));
 assert.ok(app.includes("await onRoute()"));
 assert.ok(app.includes("state.fuelTrackDeleteSelectedIds=[];state.fuelTrackDeleteConfirm=null;state.fuelTrackDeleteCleanupPaths=[]"));
 assert.ok(app.includes("onDeleteSelectionChange:changeFuelTrackDeleteSelection"));
});

test("Activity model preserves signed events, Manila summaries and filter state",()=>{
 const s=screen("activity");assert.equal(s.activityModel?.events.length,1);assert.equal(s.activityModel?.visible[0]?.id,"event-02a-1");assert.equal(s.activityModel?.counts.approved,1);assert.equal(s.activityBusy,false);assert.equal(s.activityError,"");
});
test("regular Users receive owner-scoped LightFuels actions without Admin approvals",()=>{
 const a=screen("approvals","User");assert.equal(a.approvalsModel,null);assert.equal(a.approvalActionsEnabled,false);
 const l=screen("lightfuels","User");assert.equal(l.lightFuelsModel?.role,"User");
 assert.deepEqual(l.lightFuelsModel?.queue.map(row=>row.id),[ids[0],ids[1],ids[2]]);
 assert.deepEqual(l.lightFuelsModel?.queue.map(row=>row.actionable),[false,true,true]);
 assert.deepEqual(l.lightFuelsModel?.recent.map(row=>row.id),[ids[3],peerCompleted.id]);
 assert.deepEqual(l.lightFuelsModel?.recent.map(row=>row.actionable),[true,false]);
 assert.equal(l.lightFuelsActionsEnabled,true);assert.equal(l.lightFuelsDeleteEnabled,false);
 const adminLight=screen("lightfuels");assert.equal(adminLight.lightFuelsDeleteEnabled,true);
 const n=screen("new-request","User");assert.ok(n.newRequestModel?.receiptHref?.includes("lightfuels"));
});
test("all seven sections route to native React components",()=>{
 const app=readFileSync(new URL("../apps/FuelTrack/ui/FuelTrackApp.tsx",import.meta.url),"utf8");
 for(const section of ["dashboard","analytics","requests","new-request","approvals","lightfuels","activity"])assert.ok(app.includes('screen.section === "'+section+'"'),section);
 assert.match(app,/data-fueltrack-renderer=\{nativeSection \? "react" : "legacy-bridge"\}/);
 assert.doesNotMatch(app,/React owns Dashboard, Analytics, All Requests and New Fuel Request/);
});
test("FuelTrack Cancel cannot dispatch deletion; Confirm is the sole delete action",()=>{
 const app=readFileSync(new URL("../app.js",import.meta.url),"utf8");
 const cancel=app.slice(app.indexOf("case 'ft3-delete-cancel':"),app.indexOf("case 'ft3-delete-confirm':"));
 const confirm=app.slice(app.indexOf("case 'ft3-delete-confirm':"),app.indexOf("case 'ft3-mark-refueled':"));
 assert.ok(cancel.includes("state.fuelTrackDeleteConfirm=null"));
 for(const forbidden of ["deleteFuelTrackRequests","deleteRequests","finalizeDelete","fetch("])assert.equal(cancel.includes(forbidden),false,"Cancel must not call "+forbidden);
 assert.ok(confirm.includes("await deleteFuelTrackRequests(ids)"));
 assert.ok(app.includes("async function deleteFuelTrackRequests(requestIds)"));
});

test("LightFuels exposes permanent-delete selection, confirmation and cleanup retry controls",()=>{
 const component=readFileSync(new URL("../apps/FuelTrack/ui/components/FuelTrackLightFuels.tsx",import.meta.url),"utf8");
 assert.match(component,/data-ft3-delete-select/);
 assert.match(component,/data-action="ft3-delete-one"/);
 assert.match(component,/data-action="ft3-delete-select-all">Select All/);
 assert.match(component,/data-action="ft3-delete-clear"/);
 assert.match(component,/data-action="ft3-delete-selected"/);
 assert.match(component,/data-action="ft3-delete-cleanup-retry"/);
 assert.match(component,/role="alertdialog"/);
 assert.match(component,/This action cannot be undone/);
 assert.match(component,/data-action="ft3-delete-cancel"/);
 assert.match(component,/data-action="ft3-delete-confirm"/);
 assert.match(component,/deleteEnabled\s*\?/);
 assert.match(component,/canAct\s*\?/);
 assert.match(component,/deleteConfirm\s*\?/);
});
test("React styles cover responsive layouts, dark theme and reduced motion",()=>{
 const css=readFileSync(new URL("../apps/FuelTrack/ui/styles.css",import.meta.url),"utf8");
 for(const value of ["@media(max-width:1050px)","@media(max-width:760px)","@media(max-width:520px)","@media(max-width:390px)",'data-aps-monday-theme="dark"',"prefers-reduced-motion:reduce"])assert.ok(css.includes(value),value);
 assert.match(css,/CP-FT-REACT-02A/);
});

// Preserve the ordered action contracts in all seven workspaces and LightFuels fallback.
// CP-FT-MONDAY-PARITY-02 re-laid every screen; every earlier action is still present
// (checked set-wise before this list was regenerated) and ft3-signed-request-period is new.
test("shared FuelTrack UI preserves all 68 action occurrences",()=>{
 const expected={
   "../apps/FuelTrack/ui/FuelTrackApp.tsx": [
     "ft3-signed-preflight"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackActivity.tsx": [
     "ft3-activity-expand",
     "ft3-activity-filter",
     "ft3-activity-export",
     "ft3-activity-refresh"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackAnalytics.tsx": [
     "refresh-board",
     "ft3-analytics-export",
     "refresh-board"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackApprovals.tsx": [
     "ft3-reject",
     "ft3-approve",
     "ft3-approve",
     "ft3-reject",
     "refresh-board"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackDashboard.tsx": [
     "refresh-board",
     "refresh-board"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackLightFuels.tsx": [
     "ft3-delete-one",
     "ft3-mark-refueled",
     "ft3-open-receipt",
     "ft3-view-receipt",
     "ft3-attach-receipt",
     "ft3-verify-receipt",
     "ft3-delete-one",
     "ft3-refuel-cancel",
     "ft3-refuel-amount",
     "ft3-refuel-liters",
     "ft3-refuel-cancel",
     "ft3-refuel-cancel",
     "ft3-refuel-confirm",
     "ft3-delete-select-all",
     "ft3-delete-clear",
     "ft3-delete-selected",
     "refresh-board",
     "ft3-delete-cleanup-retry",
     "ft3-delete-cancel",
     "ft3-delete-confirm"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackNewRequest.tsx": [
     "ft3-retry-backend"
   ],
   "../apps/FuelTrack/ui/components/FuelTrackRequests.tsx": [
     "ft3-request-copy",
     "ft3-request-export",
     "refresh-board",
     "ft3-request-status",
     "ft3-request-sort",
     "ft3-request-clear",
     "ft3-request-period",
     "ft3-request-expand",
     "ft3-request-expand",
     "ft3-request-expand",
     "ft3-request-more",
     "ft3-signed-request-scope",
     "refresh-board",
     "ft3-signed-request-status",
     "ft3-signed-request-period",
     "ft3-signed-request-sort",
     "ft3-signed-request-clear",
     "ft3-signed-request-expand",
     "ft3-signed-request-expand",
     "ft3-signed-request-more"
   ],
   "../fueltrack-v3-lightfuels.js": [
     "ft3-mark-refueled",
     "ft3-open-receipt",
     "ft3-attach-receipt",
     "ft3-view-receipt",
     "ft3-verify-receipt",
     "refresh-board",
     "ft3-refuel-cancel",
     "ft3-refuel-amount",
     "ft3-refuel-liters",
     "ft3-refuel-cancel",
     "ft3-refuel-cancel",
     "ft3-refuel-confirm"
   ]
 };
 let total=0;
 for(const [path,actions] of Object.entries(expected)){
  const content=readFileSync(new URL(path,import.meta.url),"utf8");
  const actual=[...content.matchAll(/data-action\s*=\s*["\']([^"\']+)["\']/g)].map(match=>match[1]);
  assert.deepEqual(actual,actions,path);
  total+=actual.length;
 }
 assert.equal(total,68);
});
