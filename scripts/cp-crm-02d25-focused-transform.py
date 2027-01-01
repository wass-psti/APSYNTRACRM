"""Generate isolated recovery fixture from previously reviewed exact source only."""
from pathlib import Path
import subprocess
p=Path('scripts/cp-crm-02d19-functional-provenance-id.mjs');s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b)
one("import {chromium} from 'playwright';","import {chromium} from 'playwright';\nimport {captureCompleteAuthEvidence} from './cp-crm-02d25-auth-capture.mjs';")
one("const identityEvidence=async()=>({calls,origins:await page.evaluate(()=>window.__qaAuthOrigins||[]),responses:authResponses});", """const identityEvidence=async()=>captureCompleteAuthEvidence({
 readOrigins:()=>page.evaluate(()=>({origins:window.__qaAuthOrigins||[],at:Date.now(),mono:performance.now(),route:location.hash})),
 readCalls:()=>calls,readResponses:()=>authResponses,timeoutMs:15000
 });""")
one("console.log('AUTH_IDENTITY_EVIDENCE '+JSON.stringify(await identityEvidence()));console.log('ALL_RPC_TIMELINE '+JSON.stringify(calls));console.log('CONTEXT_DIAGNOSTICS '+JSON.stringify(await page.evaluate(()=>window.__qaReadContextDiagnostics?.()||[])));if(process.env.AUTH_PROVENANCE==='1'){const origins=await page.evaluate(()=>window.__qaAuthOrigins||[]);console.log('AUTH_RPC_ORIGINS '+JSON.stringify(origins));console.log('AUTH_RPC_PROVENANCE_TIMELINE '+JSON.stringify(calls));}",
 """console.log('CONTEXT_DIAGNOSTICS '+JSON.stringify(await page.evaluate(()=>window.__qaReadContextDiagnostics?.()||[])));
 const identity=await identityEvidence();
 console.log('AUTH_CAPTURE_BOUNDARY '+JSON.stringify(identity.boundary));
 console.log('AUTH_IDENTITY_EVIDENCE '+JSON.stringify({calls:identity.calls,origins:identity.origins,responses:identity.responses}));console.log('ALL_RPC_TIMELINE '+JSON.stringify(identity.calls));
 if(process.env.AUTH_PROVENANCE==='1'){console.log('AUTH_RPC_ORIGINS '+JSON.stringify(identity.origins));console.log('AUTH_RPC_PROVENANCE_TIMELINE '+JSON.stringify(identity.calls));}""")
# Exact native handlers only, no control/predicate/threshold change.
anchor=" const invalidation='onStatus:updatePlatformSyncIndicator,onInvalidate:async event=>{';"
one(anchor,r""" if(process.env.CLEAR_RAIL_DIAGNOSTIC==='1'){
  const tap=(a,b)=>{assert.equal(s.split(a).length,2,a);s=s.replace(a,b);};
  const claim="if(node?.closest('.aps-board-shell')){boardScrollLeader=node;boardScrollLeaderUntil=performance.now()+1200;}";
  tap(claim,claim+"globalThis.__qaRailProbe?.mark('claim',{target:globalThis.__qaRailProbe.id(node),eventType:event.type,key:event.key||null,leader:globalThis.__qaRailProbe.id(boardScrollLeader),leaderUntil:boardScrollLeaderUntil});");
  const echo="if(boardScrollLeader&&boardScrollLeader!==source&&boardScrollLeader.isConnected&&now<boardScrollLeaderUntil)return;";
  tap(echo,echo.replace('return;',"{globalThis.__qaRailProbe?.mark('echo-skip',{source:globalThis.__qaRailProbe.id(source),leader:globalThis.__qaRailProbe.id(boardScrollLeader),leaderUntil:boardScrollLeaderUntil});return;}"));
  const propagated="boardScrollLeader=source;boardScrollLeaderUntil=now+250;";
  tap(propagated,propagated+"globalThis.__qaRailProbe?.mark('propagate-begin',{source:globalThis.__qaRailProbe.id(source),leaderUntil:boardScrollLeaderUntil});");
  const done="}finally{boardGroupScrollSyncing=false;}";
  tap(done,done+"globalThis.__qaRailProbe?.mark('propagate-end',{source:globalThis.__qaRailProbe.id(source),leaderUntil:boardScrollLeaderUntil});");
 }
"""+anchor)
# Observe actual scheduled geometry read/write in the native rail module.
anchor="    if(process.env.AUTH_PROVENANCE==='1'&&path.endsWith('/frontend/data.js')){"
one(anchor,r"""    if(process.env.CLEAR_RAIL_DIAGNOSTIC==='1'&&path.endsWith('/frontend/board/presentation/horizontal-rail.js')){
     let railSource=bytes.toString('utf8');const tap=(a,b)=>{assert.equal(railSource.split(a).length,2,a);railSource=railSource.replace(a,b);};
     const read="const railLeft=rail.scrollLeft;";
     tap(read,read+"globalThis.__qaRailProbe?.mark('geometry-measure',{rail:globalThis.__qaRailProbe.id(rail),active:globalThis.__qaRailProbe.id(active),left,railLeft,width});");
     const commit="if(left!==undefined&&Math.abs(railLeft-left)>1)rail.scrollLeft=left;";
     tap(commit,"globalThis.__qaRailProbe?.mark('geometry-write-before',{rail:globalThis.__qaRailProbe.id(rail),left,railLeft,actual:rail.scrollLeft,willWrite:left!==undefined&&Math.abs(railLeft-left)>1});"+commit+"globalThis.__qaRailProbe?.mark('geometry-write-after',{rail:globalThis.__qaRailProbe.id(rail),actual:rail.scrollLeft});");
     bytes=Buffer.from(railSource);
    }
"""+anchor)
# Only the single Clear functional branch uses this exact native sequence.
anchor="""  await page.evaluate(()=>window.scrollTo(0,0));await settle();
  const selection=page.locator('[data-board-select-item="'+items[0].id+'"]');await selection.click();"""
one(anchor,r"""  await page.evaluate(()=>window.scrollTo(0,0));await settle();
  if(process.env.CLEAR_RAIL_DIAGNOSTIC==='1')await page.evaluate(()=>{
   const selector='.board-group-scroll,.board-collapsed-rollup-scroll,[data-board-horizontal-rail]',events=[],nodes=new WeakMap();let sequence=0,overflow=false;
   const id=node=>{if(!node)return null;if(!nodes.has(node))nodes.set(node,++sequence);return {id:nodes.get(node),kind:node.matches?.('[data-board-horizontal-rail]')?'rail':node.matches?.(selector)?'group':node.tagName,connected:node.isConnected};};
   const mark=(kind,extra={})=>{if(events.length>=2000){overflow=true;return;}events.push({kind,at:performance.now(),focus:id(document.activeElement),offsets:[...document.querySelectorAll(selector)].map(n=>({node:id(n),left:n.scrollLeft})),...extra});};
   const snapshot=()=>({visibility:document.visibilityState,focus:id(document.activeElement),scrollY,overflow,events:events.slice(),geometry:[...document.querySelectorAll(selector)].map(n=>({node:id(n),left:n.scrollLeft,scrollWidth:n.scrollWidth,clientWidth:n.clientWidth,clientHeight:n.clientHeight,rect:n.getBoundingClientRect().toJSON()}))});
   const types=['pointerdown','pointerup','click','keydown','keyup','scroll','focusin','focusout','change'];
   const listen=e=>{const target=e.target?.closest?.(selector)??e.target;if(target?.nodeType!==1)return;mark('native-'+e.type,{target:id(target),key:e.key||null,stamp:e.timeStamp,trusted:e.isTrusted,prevented:e.defaultPrevented});};
   const dispose=()=>{for(const type of types)document.removeEventListener(type,listen,true);window.__qaRailProbe=null;};
   window.__qaRailProbe={id,mark,snapshot,dispose};
   for(const type of types)document.addEventListener(type,listen,{capture:true,passive:true});
   mark('before-selection');
  });
  const selection=page.locator('[data-board-select-item="'+items[0].id+'"]');await selection.click();""")
# Preserve both original actual action/predicate chains byte-for-byte. Record only after the reverse settles or on error.
anchor="""  await rail.press('ArrowLeft');await page.waitForFunction(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>e.scrollLeft===0),null,{timeout:4000});
  assert.equal(await selection.isChecked(),true);await selection.press('Space');assert.equal(await selection.isChecked(),false);
  // Real editor on a restored row;"""
one(anchor,"""  await rail.press('ArrowLeft');await page.waitForFunction(()=>[...document.querySelectorAll('[data-board-horizontal-rail],.board-group-scroll')].every(e=>e.scrollLeft===0),null,{timeout:4000});
  if(process.env.CLEAR_RAIL_DIAGNOSTIC==='1'){const proof=await page.evaluate(()=>window.__qaRailProbe.snapshot());assert.equal(proof.overflow,false);console.log('CLEAR_RAIL_DIAGNOSTIC_PASS '+JSON.stringify(proof));await page.evaluate(()=>window.__qaRailProbe.dispose());}
  assert.equal(await selection.isChecked(),true);await selection.press('Space');assert.equal(await selection.isChecked(),false);
  // Real editor on a restored row;""")
one("}catch(e){if(process.env.AUTH_PROVENANCE==='1')console.log('AUTH_RPC_ORIGINS_FAILURE '","}catch(e){if(process.env.CLEAR_RAIL_DIAGNOSTIC==='1')console.log('CLEAR_RAIL_DIAGNOSTIC_FAILURE '+JSON.stringify(await page.evaluate(()=>window.__qaRailProbe?.snapshot()||null).catch(()=>null)));if(process.env.AUTH_PROVENANCE==='1')console.log('AUTH_RPC_ORIGINS_FAILURE '")
p.with_name('cp-crm-02d25-focused-recovery.mjs').write_text(s)
