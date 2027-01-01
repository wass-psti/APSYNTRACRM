"""Only replace legacy driver-mediated vertical scroll clock; prior test gates untouched."""
from pathlib import Path
import subprocess
p=Path('scripts/cp-crm-02d18-clear-qualify.mjs')
assert subprocess.check_output(['git','hash-object','scripts/cp-crm-02c6-stable-baseline.mjs'],text=True).strip()=='cb732ca3704aa5b211c86da64bf5494b9ff458d9'
assert subprocess.check_output(['git','hash-object','scripts/cp-crm-02d18-clear-qualify.py'],text=True).strip()=='e68a8171c8bd4094cd3e54c92ca8c5d9de69b9eb'
s=p.read_text();marker="import {chromium} from 'playwright';";assert s.count(marker)==1
s=s.replace(marker,marker+"\nimport {observeVisibleScroll} from './cp-crm-02d23-visible-scroll.mjs';")
a=s.index(' const verticalScroll=[],verticalGeometry=[];')
b=s.index(' const p95=values=>',a)
s=s[:a]+''' const verticalScroll=[],verticalGeometry=[];
 for(const offset of (TOTAL===138?[110,90,50,0]:[20,15,5,0])){
  const proof=await page.evaluate(observeVisibleScroll,{offset,groupId:groups[0].id,expectedId:items[offset].id,timeout:20000});
  assert.equal(proof.geometry.id,items[offset].id);
  assert.ok(proof.first.visible&&proof.second.visible&&Math.abs(proof.geometry.scrollY-proof.targetY)<=1);
  assert.ok(proof.second.raf>proof.first.raf&&proof.elapsed>=0&&proof.maxObserverWorkMs<=2);
  verticalScroll.push(proof.elapsed);verticalGeometry.push(proof.geometry);
  console.log('VISIBLE_SCROLL_PROOF '+JSON.stringify(proof));
 }
'''+s[b:]
p.with_name('cp-crm-02d23-timing.mjs').write_text(s)
