"""Reduce existing 02D.16 observation to lean Clear-only trace. No app code/test assertion changes."""
from pathlib import Path
import subprocess,runpy
old=Path('../diagnostic/scripts/cp-crm-02d16-native-trace.py')
assert subprocess.check_output(['git','hash-object',str(old)],text=True).strip()=='a9c5c6cbaf68fe7c9491f0bf9ecd0a2aaf21e9e2'
runpy.run_path(str(old))
p=Path('scripts/cp-crm-02d16-native-trace.mjs');s=p.read_text()
oldcat='devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline,disabled-by-default-v8.cpu_profiler,disabled-by-default-devtools.timeline.invalidationTracking'
assert s.count(oldcat)==1
s=s.replace(oldcat,'devtools.timeline,blink.user_timing')
start=s.index(' if(nativeTraceCdp){\n  const timeline=await page.evaluate(()=>{window.__qaNativeCausal.point(\'native-navigation-painted\')')
end=s.index(' if(pendingRoute){',start)
block=s[start:end]
assert block.count("window.__qaNativeCausal.point('native-navigation-painted');")==1
block=block.replace("window.__qaNativeCausal.point('native-navigation-painted');","window.__qaNativeCausal.point('clear-trace-stop');")
s=s[:start]+s[end:]
needle="  if(nativeTraceCdp)await page.evaluate(()=>{window.__qaNativeCausal.point('fixture-clear-painted');window.__qaNativeCausal.setPhase('scroll');});"
assert s.count(needle)==1
s=s.replace(needle,"  if(nativeTraceCdp)await page.evaluate(()=>window.__qaNativeCausal.point('fixture-clear-painted'));\n"+block)
# Do not append navigation markers to a stopped timeline; normal navigation and
# exact scroll/route/permission checks still execute after trace collection.
needle="window.__qaNativeCausal?.setPhase('navigation');window.__qaNativeCausal?.point('native-navigation-start');"
assert s.count(needle)==1
s=s.replace(needle,'')
Path('scripts/cp-crm-02d17-clear-trace.mjs').write_text(s)
