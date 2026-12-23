import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGroupRestoreReconciler} from '../services/recovery-history.js';
const [userId,workspaceId,boardId,groupId,other]=[1,2,3,4,5].map(i=>'c2a7b6aa-1331-4000-8000-00000000000'+i);
const archivedAt='2026-12-17T03:24:10.810589+00:00',updatedAt='2026-12-17T03:41:09.85554+00:00';
const row={id:groupId,board_id:boardId,workspace_id:workspaceId,type:'Groups',tab:'archive',title:'Test',board_name:'Board',updated_at:archivedAt,occurred_at:archivedAt,can_restore:true,can_delete:false,item_count:1};
const receipt={action:'restore',boardId,groupId,itemCount:1,updatedAt};
const detail={board:{id:boardId,workspace_id:workspaceId,status:'active',item_count:1},groups:[{id:groupId,board_id:boardId,updated_at:updatedAt,total_item_count:1}],pagination:{loaded:true,total_count:1,group_counts:[{group_id:groupId,total_count:1,active_count:1,archived_count:0}]}};
function fixture({readBoard=async()=>detail,loadHistory=async()=>[],verify=async()=>{},isPublished=()=>true,filter={tab:'archive',year:2026,month:12},record=row,delays=[0,0]}={}){
 const rec=createGroupRestoreReconciler({delays,wait:async()=>{}});let writes=0,boards=0,histories=0;
 const args={userId,workspaceId,row:record,filter,verify,
 api:{rpc:async(name,p)=>{assert.equal(name,'wm_r143_group_lifecycle_v2');assert.equal(p.p_action,'restore');writes++;return receipt;}},
 readBoard:async()=>readBoard(++boards),loadHistory:async()=>loadHistory(++histories),isPublished};
 return {rec,args,counts:()=>({writes,boards,histories})};
}
test('read invalidation does not block obtaining separately authorized history; later read reconciles',async()=>{
 const f=fixture({readBoard:async n=>{if(n===1)throw Object.assign(Error('invalidated'),{code:'BOARD_READ_INVALIDATED'});return detail;}});
 const r=await f.rec.restore(f.args);
 assert.deepEqual(r.verifiedHistory,[]);assert.deepEqual(r.verifiedBoard,detail.board);assert.deepEqual(f.counts(),{writes:1,boards:2,histories:2});
});
test('empty authoritative history survives failed board verification and recheck needs no second write',async()=>{
 let fail=true;
 const f=fixture({readBoard:async()=>fail?null:detail});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot.length===0&&e.recoveryDiagnostic.reason==='board-snapshot-unverified');
 assert.equal(f.rec.status({userId,workspaceId,row}),'receipt');
 fail=false;assert.deepEqual((await f.rec.restore(f.args)).verifiedHistory,[]);assert.equal(f.counts().writes,1);
});
test('latest real history snapshot is retained without board proof while pending',async()=>{
 const otherRow={id:other,type:'Groups'};
 const f=fixture({loadHistory:async n=>n===1?[row]:[row,otherRow],readBoard:async()=>null});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot.length===2&&e.historySnapshot[0]===row&&e.recoveryDiagnostic.reason==='board-snapshot-unverified');
});
test('failed history read is distinct from a genuine empty result',async()=>{
 const f=fixture({loadHistory:async()=>{throw Error('unavailable');}});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot===null&&e.recoveryDiagnostic.reason==='history-read-unavailable');
});
test('permission denial after previous authorized history never returns its snapshot',async()=>{
 const f=fixture({readBoard:async n=>{if(n===2)throw Object.assign(Error('denied'),{status:403});return null;}});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot===null);
});
test('a changed signed scope after empty history never publishes it',async()=>{
 let changed=false;
 const f=fixture({loadHistory:async()=>{changed=true;return [];},verify:async()=>{if(changed)throw Object.assign(Error('denied'),{status:403});}});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.historySnapshot===null);
});
test('Trash path uses the same read-only pending recheck and preserves the receipt',async()=>{
 let fail=true;const f=fixture({record:{...row,tab:'trash'},filter:{tab:'trash',year:2026,month:12},readBoard:async()=>fail?null:detail});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&Array.isArray(e.historySnapshot));
 fail=false;assert.equal((await f.rec.restore(f.args)).receipt,receipt);assert.equal(f.counts().writes,1);
});
test('a board confirmed by server but not published remains pending',async()=>{
 const f=fixture({isPublished:()=>false});
 await assert.rejects(f.rec.restore(f.args),e=>e.code==='GROUP_RESTORE_SYNC_PENDING'&&e.recoveryDiagnostic.reason==='board-publication-pending');
});
test('background publication is fenced during group restoration, without removing signed view checks',()=>{
 const app=readFileSync(new URL('../../app.js',import.meta.url),'utf8');
 assert.match(app,/document\.querySelector\('dialog\.mb-ah-dialog\[open\]'\)\?\.historyRestoreBusy===true/);
 const branch=app.slice(app.indexOf("}else if(row.type==='Groups'&&"),app.indexOf("}else if(row.type==='Items'&&row.tab==='archive'"));
 assert.match(branch,/visibleBoardRefreshSerial\+\+/);assert.doesNotMatch(branch,/refreshBoardCardLists\(/);
 assert.match(branch,/afterCommit:async\(\)=>\{assertCurrent\(\);\}/);
 assert.match(app,/if\(view==='board'&&boardId&&!nativeModuleId&&await db\.allowed\(boardId,'view'\)!==true\)/);
 assert.match(app,/quietReadAtStart!==visibleBoardRefreshSerial/);
});
test('group pending UI keeps authorized history snapshot and exposes independent recheck without a second read refresh',()=>{
 const ui=readFileSync(new URL('../presentation/board-archive-history.js',import.meta.url),'utf8');
 assert.match(ui,/dialog\.historyRestoreBusy=row\.type==='Groups'/);
 assert.match(ui,/busy=false;dialog\.historyRestoreBusy=false/);
 assert.match(ui,/if\(Array\.isArray\(error\.historySnapshot\)\)\{rows=error\.historySnapshot/);
 assert.match(ui,/pendingRestore=\{row,filter\}/);
 assert.match(ui,/if\(pendingMatches\(\)\)void restore\(pendingRestore\.row\)/);
 assert.match(ui,/if\(row\.type!=='Groups'\)\{if\(!verified\)await refresh\(\);\}/);
});
