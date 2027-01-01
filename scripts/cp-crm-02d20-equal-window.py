"""Generate read-only observational 40-second equal-window fixture from exact baseline."""
from pathlib import Path
import subprocess
p=Path('scripts/cp-crm-02c6-stable-baseline.mjs')
assert subprocess.check_output(['git','hash-object',str(p)],text=True).strip()=='cb732ca3704aa5b211c86da64bf5494b9ff458d9'
s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
one("globalThis.__qaReadContextDiagnostics??=()=>db.getWorkspaceContextDiagnostics();","globalThis.__qaReadContextDiagnostics??=()=>db.getWorkspaceContextDiagnostics();globalThis.__qaEqualScope??=()=>({actor:auth.userId,contextActor:state.context?.user_id,workspace:state.context?.workspace_id,board:state.boardId,route:location.hash,view:state.view,tab:state.tab,signedIn:auth.isSignedIn,edit:state.edit,manage:state.boardManage,roleVerified:state.roleVerified,adminVerified:state.adminVerified,visible:document.visibilityState,routeSerial});")
one("    if(process.env.KEY_GUARD==='1'",r"""    if(path.endsWith('/frontend/data.js')){
     let data=bytes.toString('utf8');const marker=' rpc(name,args={},options={}){';assert.equal(data.split(marker).length,2);
     data=data.replace(marker,marker+"if(['intracom_list_v1','chatroom_list_conversations_v1','tl03_quotation_pending_approvals','fueltrans_notification_inbox_v1','wm_board_update_inbox_v3'].includes(name))(globalThis.__qaNotificationOrigins??=[]).push({at:Date.now(),name,args,route:location.hash,stack:(new Error().stack||'').split('\\n').slice(1,9)});");bytes=Buffer.from(data);
    }
    if(path.endsWith('/frontend/platform-sync.js')){
     let data=bytes.toString('utf8');for(const [marker,kind] of [[' async connectOnce(gen=this.generation){','connect'],[' reconnect(gen){','reconnect']]){
      assert.equal(data.split(marker).length,2,marker);data=data.replace(marker,marker+"(globalThis.__qaSyncLifecycle??=[]).push({at:Date.now(),kind:"+JSON.stringify(kind)+",generation:gen,route:location.hash,userId:this.scope?.userId,workspaceId:this.scope?.workspaceId});");
     }bytes=Buffer.from(data);
    }
    if(path.endsWith('/frontend/notification-host.js')){
     let data=bytes.toString('utf8');const marker='      snapshot = aggregate(loaded);';assert.equal(data.split(marker).length,2);
     data=data.replace(marker,marker+"(globalThis.__qaNotificationPhases??=[]).push({kind:'full-complete',at:Date.now(),userId:scope.userId,workspaceId:scope.workspaceId,route:location.hash});");
     const poll='    polling = true;';assert.equal(data.split(poll).length,2);
     data=data.replace(poll,poll+"(globalThis.__qaNotificationPhases??=[]).push({kind:'poll',at:Date.now(),force,userId:scope.userId,workspaceId:scope.workspaceId,route:location.hash});");bytes=Buffer.from(data);
    }
    if(process.env.KEY_GUARD==='1'""")
one(" if(narrowQualify){\n  assert.equal(preflight,false);",r""" if(process.env.EQUAL_WINDOW==='1'){
  // The first real connect and the initial full notification refresh must complete
  // before the same 40-second live-clock, foreground, no-gesture observation.
  await page.waitForFunction(()=>window.__qaAuthOrigins?.some(o=>o.stack.some(s=>s.includes('PlatformSync.authenticate')))&&window.__qaNotificationPhases?.some(x=>x.kind==='full-complete'),null,{timeout:15000});
  const start=await page.evaluate(()=>({at:Date.now(),mono:performance.now(),scope:window.__qaEqualScope(),ids:[...document.querySelectorAll('tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow),drawer:!!document.getElementById('aps-monday-notifications')&&!document.getElementById('aps-monday-notifications').hidden}));
  assert.equal(start.scope.actor,actor);assert.equal(start.scope.contextActor,actor);assert.equal(start.scope.workspace,workspaceId);assert.equal(start.scope.board,boardId);assert.equal(start.scope.route,'#/boards/'+boardId);assert.equal(start.scope.signedIn,true);assert.equal(start.scope.edit,true);assert.equal(start.scope.visible,'visible');assert.equal(start.drawer,false);assert.deepEqual(start.ids,initialIds);
  const finish=await page.evaluate(()=>new Promise(resolve=>setTimeout(()=>resolve({at:Date.now(),mono:performance.now(),scope:window.__qaEqualScope(),ids:[...document.querySelectorAll('tbody tr[data-bulk-row]')].map(r=>r.dataset.bulkRow),drawer:!!document.getElementById('aps-monday-notifications')&&!document.getElementById('aps-monday-notifications').hidden,auth:window.__qaAuthOrigins||[],lifecycle:window.__qaSyncLifecycle||[],notificationOrigins:window.__qaNotificationOrigins||[],notificationPhases:window.__qaNotificationPhases||[],syncEvents:window.__syncEvents||[]}),40000)));
  assert.ok(finish.mono-start.mono>=40000&&finish.mono-start.mono<=40100,'equal live observation duration');
  assert.deepEqual(finish.scope,start.scope);assert.deepEqual(finish.ids,start.ids);assert.equal(finish.drawer,false);
  console.log('EQUAL_WINDOW_EVIDENCE '+JSON.stringify({width,total:TOTAL,start,finish,calls,errors}));
  assert.deepEqual(errors,[]);assert.ok(!calls.some(c=>/wm_set_board_cell|wm_create|wm_delete|wm_board_group_cas|wm_board_group_view_set/.test(c.rpc)),'no operational writes');
  continue;
 }
 if(narrowQualify){
  assert.equal(preflight,false);""")
p.with_name('cp-crm-02d20-equal-window.mjs').write_text(s)
