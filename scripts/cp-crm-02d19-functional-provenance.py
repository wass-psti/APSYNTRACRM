"""Diagnostic-only amendment to immutable CP-02D.18 generated fixture."""
from pathlib import Path
import subprocess
assert subprocess.check_output(['git','hash-object','scripts/cp-crm-02d18-clear-qualify.py'],text=True).strip()=='e68a8171c8bd4094cd3e54c92ca8c5d9de69b9eb'
p=Path('scripts/cp-crm-02d18-clear-qualify.mjs')
s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
one('const calls=[],errors=[];','const calls=[],errors=[],strictClearRpcFailures=[];')
one("const performClear=async(positive,cycle)=>{await refs();const before=calls.length;\n    await page.locator('[data-mb71-clear]').click();await waitFull();",
"""const performClear=async(positive,cycle)=>{await refs();const before=calls.length,atStart=Date.now();
    await page.locator('[data-mb71-clear]').click();await waitFull();
    const atExact=Date.now(),exactCount=calls.length;""")
one("    assert.equal(calls.length,before,'Clear projection must issue no RPC');",
"""    const phase={cycle,atStart,atExact,atEnd:Date.now(),before,exactCount,end:calls.length,calls:calls.slice(before)};
    // Preserve the original strict gate, but defer its assertion until all independent
    // functional evidence and full-lifetime provenance have been captured.
    console.log('CLEAR_RPC_PHASE '+JSON.stringify(phase));
    if(phase.end!==before)strictClearRpcFailures.push(phase);""")
one("  await editor.fill('Restored model synthetic edit');await editor.press('Enter');\n  await page.waitForFunction(({id,key})=>document.querySelector('[data-action=\"inline-cell-start\"][data-column-key=\"'+key+'\"][data-item-id=\"'+id+'\"]')?.textContent.includes('Restored model synthetic edit'),{id:item.id,key:'col:'+col.id},{timeout:15000});\n  assert.equal(entry.value,'Restored model synthetic edit');",
"""  await editor.fill('Restored model synthetic edit');
  const submitAt=Date.now();
  const responsePromise=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/rpc/wm_set_board_cell_if_current'),{timeout:15000});
  await editor.press('Enter');
  const response=await responsePromise;
  assert.equal(response.status(),200);
  assert.equal(await response.finished(),null);
  assert.equal(await response.json(),true);
  assert.equal(entry.value,'Restored model synthetic edit');
  const remaining=15000-(Date.now()-submitAt);assert.ok(remaining>0,'original persistence deadline');
  await page.waitForFunction(({id,key})=>{const t=document.querySelector('[data-action="inline-cell-start"][data-column-key="'+key+'"][data-item-id="'+id+'"]');return t?.textContent.includes('Restored model synthetic edit')&&!t.hasAttribute('data-inline-save')&&!document.querySelector('[data-inline-cell-form]');},{id:item.id,key:'col:'+col.id},{timeout:remaining});
  assert.ok(Date.now()-submitAt<=15000,'original persistence deadline');
  console.log('CLEAR_AUTOSAVE_CONFIRMED_RESPONSE '+JSON.stringify({status:response.status(),persisted:entry.value,settled:true,elapsed:Date.now()-submitAt}));""")
one(" }catch(e){if(process.env.AUTH_PROVENANCE==='1')"," if(strictClearRpcFailures.length){console.log('CLEAR_STRICT_RPC_FAILURES '+JSON.stringify(strictClearRpcFailures));assert.fail('Clear projection must issue no RPC (strict original phase gate)');}\n }catch(e){if(process.env.AUTH_PROVENANCE==='1')")
# Success and failure retain full-lifetime origin stacks using existing AUTH_PROVENANCE interception.
p.with_name('cp-crm-02d19-functional-provenance.mjs').write_text(s)
