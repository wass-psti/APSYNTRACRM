import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
const chromium=process.env.CHROMIUM_PATH||'chromium';
const dir=mkdtempSync(join(tmpdir(),'aps-registry-browser-'));
try{
 const source=readFileSync(new URL('../frontend/navigation/stable-registry-presentation.js',import.meta.url),'utf8').replace('export function','function');
 const cases=[['Fund Tracker','data-frt-solid-host','data-frt-solid-root'],['Order Intake','data-oi-react-host','data-oi-react-root'],['Material Sourcing','class="ms-native-sourcing"','data-ms-react-root']];
 const viewports=[[1440,900],[768,1024],[390,844]];
 for(const [width,height] of viewports){
  const html='<!doctype html><meta charset="utf-8"><body><main></main><pre id="result">pending</pre><script>'+source+'\n('+function(cases){
   try{
    let cycles=0;
    const root=document.querySelector('main');
    function check(value,message){if(!value)throw Error(message);}
    for(const [name,selector,marker] of cases){
     const markup=(count,body)=>'<section><p>Total '+count+'</p><div '+selector+'>'+body+'</div><input id="search" value=""><details><summary>Drawer</summary><textarea></textarea></details></section>';
     const before=markup(1,'native rows');
     root.innerHTML=before;
     const host=root.querySelector('section > div');
     host.setAttribute(marker,'true');
     host.innerHTML='<button>React-owned record</button>';
     const record=host.firstChild;
     const input=root.querySelector('input');input.value='unsaved';input.focus();
     const drawer=root.querySelector('details');drawer.open=true;
     for(let i=0;i<20;i++){
      check(reconcileRegistryPresentation(root,before,before),name+' unchanged');
      check(host.isConnected&&host.firstChild===record,name+' identity');cycles++;
     }
     const changed=markup(2,'new native rows');
     check(reconcileRegistryPresentation(root,changed,before),name+' changed');
     check(root.querySelector('p').textContent==='Total 2',name+' native text');
     check(host.isConnected&&host.firstChild===record&&input.value==='unsaved'&&drawer.open&&document.activeElement===input,name+' state');
     check(!reconcileRegistryPresentation(root,changed.replace('<p>','<h2>').replace('</p>','</h2>'),changed),name+' structural fallback');
     check(root.querySelector('p').textContent==='Total 2',name+' atomic fallback');
    }
    document.querySelector('#result').textContent='PASS '+cycles;
   }catch(error){document.querySelector('#result').textContent='FAIL '+error.message;}
  }.toString()+')('+JSON.stringify(cases)+');</script>';
  const file=join(dir,'fixture.html');writeFileSync(file,html);
  const run=spawnSync(chromium,['--headless','--disable-gpu','--no-first-run','--user-data-dir='+join(dir,'profile-'+width),'--window-size='+width+','+height,'--dump-dom','file://'+file],{encoding:'utf8',timeout:30000});
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/<pre id="result">PASS 60<\/pre>/,run.stdout.slice(-3000));
  console.log(width+'x'+height+': 3 fixture hosts, 60 unchanged cycles, native text and state checks PASS');
 }
}finally{rmSync(dir,{recursive:true,force:true});}
