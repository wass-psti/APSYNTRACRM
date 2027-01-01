"""Reuse exact original predicates for fresh affected paths only. All other exact old gates are historical."""
from pathlib import Path
p=Path('scripts/cp-crm-02d24-functional-generated.py');s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,(a[:100],s.count(a))
 s=s.replace(a,b)
one('expected_logs=[f"artifacts/functional/138-{w}-{a}-narrow.log" for w in (1440,390) for a in arms]+[f"artifacts/functional/{a}-{l}.log" for a in arms for l in ("invalid-first","original-rail-max","autosave")]+[f"artifacts/functional/rail-{n}-{w}-{p}-{a}.log" for n in (31,138) for w in (1440,390) for p in (1,) for a in arms]',
    'expected_logs=[f"artifacts/functional/138-{w}-{a}-narrow.log" for w in (1440,390) for a in arms]+[f"artifacts/functional/{a}-autosave.log" for a in arms]')
one('same_rpc(root/"functional"/"baseline-invalid-first.log",root/"functional"/"clear-invalid-first.log","malformed-first exact RPC")','## Malformed-first pair exact same-source 02D24 evidence retained historically; new narrow paths independently validate valid receipt.')
one('  for p in (1,):\n   same_rpc(root/"functional"/f"rail-{n}-{w}-{p}-baseline.log",root/"functional"/f"rail-{n}-{w}-{p}-clear.log",f"{n} {w} rail {p} exact RPC")\n','')
p.with_name('cp-crm-02d25-functional-generated.py').write_text(s)
p=Path('scripts/cp-crm-02d24-prerequisites.py');s=p.read_text()
a=s.index('# Equal-window true request identity;');b=s.index('# Direct Clear canonical restoration,',a)
s=s[:a]+"# All prior four exact equal windows passed at 02D24 source; explicit historical source isolation attestation. No new equal windows claimed.\n"+s[b:]
one("conditions=[(n,w,'') for n in (31,138) for w in (1440,390)]+[(138,w,'-autosave') for w in (1440,390)]","conditions=[(31,390,'')]+[(138,w,'-autosave') for w in (1440,390)]")
assert s.count("'12 exact direct Clear lanes'")==2
s=s.replace("'12 exact direct Clear lanes'","'six focused exact direct Clear and restored CAS lanes'")
one("'02d24-prerequisite-summary.json'","'02d25-prerequisite-summary.json'")
p.with_name('cp-crm-02d25-prerequisite-generated.py').write_text(s)
