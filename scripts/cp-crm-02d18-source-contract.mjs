import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import path from 'node:path';
const base=path.dirname(new URL(import.meta.url).pathname);
const read=(f)=>readFileSync(path.join(base,f),'utf8').replace(/^import .*;\n/gm,'').replace(/\bexport\s+/g,'');
const windowSource=read('candidate/frontend/board/presentation/window.js');
const presentation=read('candidate/frontend/board/presentation/presentation.js');
const stub=`const cellColor=()=>'',renderColumnDescriptionIndicator=()=>'',headerSortMarkup=()=>'',icon=()=>'<svg aria-hidden="true"></svg>';
const scheduleBoardGeometry=()=>{throw Error('stage must not schedule observers');};`;
const context=vm.createContext({});
const q=vm.runInContext(`(()=>{${stub}\n${windowSource}\n${presentation}\nreturn {boardTable,createSoleBoardWindowStage,visibleBoardWindowIds,resetBoardWindows,boardWindowSlice,allBoardWindowIds,prepareSoleBoardWindowRetirement};})()`,context);
const rows=n=>Array.from({length:n},(_,i)=>({itemId:'A'+i,search:'synthetic item '+i,cells:{record:'<button data-cell="name">Item '+i+'</button>',status:'<button data-cell="status">Ready</button>'},statusKeys:[]}));
let checked=0;
const check=(v,m)=>{assert.ok(v,m);checked++};
const makeTable=(html,id,isConnected=true)=>{
 const attrs=new Map();if(html.includes('data-board-virtual="true"'))attrs.set('data-board-virtual','true');
 const count=html.match(/aria-rowcount="(\d+)"/);if(count)attrs.set('aria-rowcount',count[1]);
 const tr=[...html.matchAll(/data-bulk-row="([^"]+)" aria-rowindex="([^"]+)"/g)].map(m=>({dataset:{bulkRow:m[1]},getAttribute:k=>k==='aria-rowindex'?m[2]:null}));
 const body={querySelectorAll:()=>tr};
 return {dataset:{groupId:id},isConnected,tBodies:[body],hasAttribute:k=>attrs.has(k),getAttribute:k=>attrs.get(k)??null};
};
for(const width of [1440,390]){
 const config={columns:[{key:'record',title:'Item'},{key:'status',title:'Status'}],layout:{widths:{record:290,status:190}},groupId:'A',teamDesign:true,selection:{enabled:true,selected:new Set()},footer:'<input aria-label="Add row">',summaries:{record:'',status:''},viewOptions:{phone:width===390}};
 for(const n of [23,130]){
  q.resetBoardWindows();
  const native=q.boardTable({...config,rows:rows(n)});
  const nativeIds=Array.from(q.visibleBoardWindowIds('A')||[]);
  q.resetBoardWindows();
  const stage=q.createSoleBoardWindowStage();check(stage,'stage creation');
  const staged=q.boardTable({...config,rows:rows(n),registerWindow:stage.register});
  check(staged===native,'byte-identical canonical native renderer');
  check(q.visibleBoardWindowIds('A')===null,'no registry side effects during prep');
  const oldHtml=q.boardTable({...config,rows:[rows(n)[13]]});
  const table=makeTable(oldHtml,'A'),next=makeTable(staged,'A',false);
  if(n===23){
   check(nativeIds.length===0&&!staged.includes('data-board-virtual="true"'),'31-row board native small group not virtual');
   check(stage.prepareCommit(table,next,rows(n).map(r=>r.itemId))===null,'small/nonvirtual clear always fallback');
   continue;
  }
  check(nativeIds.length===130,'native initial model all IDs');
  check(next.tBodies[0].querySelectorAll().length===48,'initial 48 exact rows');
  check(stage.prepareCommit(table,next,[...nativeIds].reverse())===null,'reject wrong order');
  check(q.visibleBoardWindowIds('A')===null,'wrong plan no side effects');
  const staleTable=makeTable(oldHtml,'A');
  const staleActivation=stage.prepareCommit(staleTable,next,nativeIds);
  check(typeof staleActivation==='function','valid preflight');
  staleTable.isConnected=false;
  check(!staleActivation()&&q.visibleBoardWindowIds('A')===null,'disconnect before commit denied');
  const movedTable=makeTable(oldHtml,'A');const moved=stage.prepareCommit(movedTable,next,nativeIds);movedTable.tBodies[0]={};
  check(!moved()&&q.visibleBoardWindowIds('A')===null,'changed tbody denied');
  const activate=stage.prepareCommit(table,next,nativeIds);check(activate,'prepare valid');
  check(q.visibleBoardWindowIds('A')===null,'no registry before commit');
  check(activate()&&!activate(),'one-use atomic publication');
  check(Array.from(q.allBoardWindowIds()).join('|')===nativeIds.join('|'),'exact full logical IDs');
  check(q.createSoleBoardWindowStage()===null,'occupied registry rejects');
  q.resetBoardWindows();check(q.allBoardWindowIds().length===0,'native reset clears model');
  // competing stage may never overwrite a different native model.
  const conflict=q.createSoleBoardWindowStage();const markup=q.boardTable({...config,rows:rows(n),registerWindow:conflict.register});
  const competing=conflict.prepareCommit(table,makeTable(markup,'A',false),nativeIds);
  q.boardTable({...config,groupId:'B',rows:rows(70)});
  check(!competing()&&q.visibleBoardWindowIds('A')===null&&q.visibleBoardWindowIds('B').length===70,'competing registry change denied');
  q.resetBoardWindows();
 }
 console.log('STAGED_CANONICAL_AND_OWNERSHIP_PASS',width);
}
const app=readFileSync(path.join(base,'candidate/frontend/app.js'),'utf8');
const clear=app.slice(app.indexOf('function prepareOrdinaryClearRestoration('),app.indexOf('function scheduleBoardSearchProjection('));
const c=vm.createContext({state:{boardItemSearch:'Q'},boardSearchProjectionTimer:null});vm.runInContext(clear,c);
const snapshot={query:'Q',clearShape:'x',clearChangedGroup:'A'};
for(const args of [[null,{},{}],[{query:'Q',clearShape:null},{},{}],[{query:'Q',clearShape:'x',clearChangedGroup:false},{},{}],
[snapshot,{isConnected:false,hidden:false},{value:'Q',isConnected:true}],
[snapshot,{isConnected:true,hidden:true},{value:'Q',isConnected:true}],
[snapshot,{isConnected:true,hidden:false},{value:'different',isConnected:true}],
[snapshot,{isConnected:true,hidden:false},{value:'Q',isConnected:false}]])check(c.prepareOrdinaryClearRestoration(...args)===null,'early fallback');
console.log('EARLY_FALLBACK_PASS',7);
const fixtureItems=Array.from({length:31},(_,i)=>({id:'i'+i,group_id:i<23?'A':'B'}));
const fixtureGroups=[{id:'A'},{id:'B'}];
const makeShape=(a,b)=>JSON.stringify([[['A',false,a],...(b===null?[]:[['B',false,b]])],[],false]);
function guardContext({total=31,overrides={},snapshotOverrides={},stateOverrides={},rootOverrides={}}={}){
 const items=total===31?fixtureItems:Array.from({length:138},(_,i)=>({id:'i'+i,group_id:i<130?'A':'B'}));
 const A=items.filter(x=>x.group_id==='A').map(x=>x.id),B=items.filter(x=>x.group_id==='B').map(x=>x.id);
 const detail={board:{id:'board',workspace_id:'workspace'},items,groups:fixtureGroups,pagination:{loaded:true,has_more:false}};
 const button={isConnected:true,hidden:false};
 const host={querySelector(sel){return sel.includes('clear')?button:sel.includes('panel')?{hidden:true}:{getAttribute:()=> 'false'}},classList:{contains:k=>k==='has-query'}};
 const input={value:'Q',isConnected:true,placeholder:'Search this board',closest:()=>host};
 const rails=[0,0,0].map(scrollLeft=>({scrollLeft}));
 const root={querySelector:()=>null,querySelectorAll:sel=>sel.includes('rail')?rails:[],...rootOverrides};
 const state={boardItemSearch:'Q',board:detail,context:{user_id:'actor',workspace_id:'workspace'},boardId:'board',boardItemSearchBoard:'board',edit:true,boardManage:true,roleVerified:true,adminVerified:true,view:'board',tab:'items',...stateOverrides};
 const snap={query:'Q',clearShape:makeShape(A,B),shape:makeShape([A[13]],total===31?null:B),clearChangedGroup:'A',detail,actor:'actor',workspace:'workspace',boardId:'board',route:1,edit:true,manage:true,roleVerified:true,adminVerified:true,dataSignature:'data',viewSignature:'view',groupRender:{},groupMarkup:new Map([['A','previous']]),filterMarkup:{args:{mode:'quick'}},groups:fixtureGroups,...snapshotOverrides};
 const globals={state,auth:{userId:'actor',isSignedIn:true},boardSearchProjectionTimer:null,ordinarySearchNoopAncillaryReady:()=>true,routeSerial:1,boardViewFilterScope:'actor|workspace|board',
 profileSettingsSession:null,document:{activeElement:button,querySelector:()=>null},pendingBoardContent:null,modal:null,boardNewRows:{busy:()=>false},teamSubitemPanels:new Map(),boardViewRenaming:false,teamGroupSaves:false,statusEditorPicker:null,statusPolicySaving:false,boardResize:null,boardDrag:null,boardTouch:null,boardUpdatesOpenItem:null,itemSelection:{size:0},boardFilterMode:'quick',
 root,ordinarySearchNoopViewSignature:()=> 'view',ordinarySearchNoopDataSignature:()=> 'data',shellBodyMarkup:'canonical',window:{scrollY:0},
 boardUpdateCounts:new Map([[detail,{identity:'id',requested:new Set(items.map(x=>x.id))}]]),boardUpdatesIdentity:()=> 'id',
 ordinarySearchNoopShape:()=>makeShape(A,B),BOARD_WINDOW_THRESHOLD:60,createSoleBoardWindowStage:()=>{throw Error('REACHED_STAGE')},...overrides};
 const v=vm.createContext(globals);vm.runInContext(clear,v);return {call:()=>v.prepareOrdinaryClearRestoration(snap,button,input),globals};
}
check(guardContext().call()===null,'31 row removed group fallback before stage');
assert.throws(()=>guardContext({total:138}).call(),/REACHED_STAGE/);checked++;
for(const opts of [
 {snapshotOverrides:{actor:'foreign'}},{snapshotOverrides:{workspace:'foreign'}},{snapshotOverrides:{route:2}},
 {snapshotOverrides:{clearShape:'wrong'}},{snapshotOverrides:{viewSignature:'stale'}},
 {snapshotOverrides:{dataSignature:'stale'}},{stateOverrides:{inlineCell:{}}},
 {stateOverrides:{workspaceTransitionPending:true}},{overrides:{boardSearchProjectionTimer:1}},
 {overrides:{ordinarySearchNoopAncillaryReady:()=>false}},{overrides:{itemSelection:{size:1}}},
 {overrides:{window:{scrollY:36}}},{rootOverrides:{querySelector:()=>({})}},
 {rootOverrides:{querySelectorAll:sel=>sel.includes('inline')?[{value:'draft'}]:[{scrollLeft:0},{scrollLeft:0},{scrollLeft:0}]}},
 {stateOverrides:{roleVerified:false}},{overrides:{statusPolicySaving:true}}
])check(guardContext({total:138,...opts}).call()===null,'stale/active UI guard');
console.log('SCOPED_CLEAR_FALLBACK_AND_STAGE_ENTRY_PASS',18);

console.log('TOTAL_EXACT_SOURCE_CONTRACTS',checked);
