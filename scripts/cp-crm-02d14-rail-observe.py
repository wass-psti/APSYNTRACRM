"""Instrument exact native test copy only. Leave gestures, predicates and timeout intact."""
from pathlib import Path
import subprocess
source=Path('scripts/board-team-layout-mount-browser.mjs')
assert subprocess.check_output(['git','hash-object',str(source)],text=True).strip()=='9585a8881d145124a2e49e990cb1fb46cd16d4fe'
text=source.read_text()
marker="  const rail=page.locator('[data-board-horizontal-rail]');\n  await rail.press('ArrowRight');"
instrument=r"""  const rail=page.locator('[data-board-horizontal-rail]');
  await page.evaluate(()=>{
   const selector='[data-board-horizontal-rail],.board-group-scroll',nodes=[...document.querySelectorAll(selector)];
   const events=[]; const node=e=>e?{tag:e.tagName,id:e.id||null,cls:typeof e.className==='string'?e.className:null}:null;
   const capture=e=>{
    if(events.length>=500)return;
    if(e.type==='scroll'&&!nodes.includes(e.target))return;
    const target=e.target;
    events.push({t:performance.now(),event:e.type,trusted:e.isTrusted,key:e.key??null,target:node(target),railIndex:nodes.indexOf(target),lefts:nodes.map(n=>n.scrollLeft),focus:node(document.activeElement),defaultPrevented:e.defaultPrevented});
   };
   for(const type of ['keydown','keyup','scroll','scrollend','focusin','focusout'])document.addEventListener(type,capture,{capture:true,passive:true});
   window.__nativeRailObserve=()=>({events,focus:node(document.activeElement),scrollY,initialNodesConnected:nodes.map(n=>n.isConnected),rails:[...document.querySelectorAll(selector)].map(n=>({node:node(n),identity:nodes.indexOf(n),left:n.scrollLeft,max:n.scrollWidth-n.clientWidth,clientWidth:n.clientWidth,scrollWidth:n.scrollWidth,clientHeight:n.clientHeight,box:n.getBoundingClientRect().toJSON()}))});
  });
  await rail.press('ArrowRight');"""
assert text.count(marker)==1
text=text.replace(marker,instrument)
failure=" }catch(e){console.log('FIXTURE_FAILURE'"
replaced=" }catch(e){console.log('NATIVE_RAIL_FAILURE_SNAPSHOT '+JSON.stringify(await page.evaluate(()=>window.__nativeRailObserve?.()??null).catch(error=>({snapshotError:error.message}))));console.log('FIXTURE_FAILURE'"
assert text.count(failure)==1
text=text.replace(failure,replaced)
success="  console.log('BOARD_MOBILE_SEARCH_SELECTION_PASS '"
replaced_success="  console.log('NATIVE_RAIL_SUCCESS_SNAPSHOT '+JSON.stringify(await page.evaluate(()=>window.__nativeRailObserve())));\n"+success
assert text.count(success)==1
text=text.replace(success,replaced_success)
assert text.replace(instrument,marker).replace(replaced,failure).replace(replaced_success,success)==source.read_text()
Path('scripts/cp-crm-02d14-native-rail.mjs').write_text(text)
