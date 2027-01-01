"""Reuse every CP-02D15 functional/timing metric; only exact source arm and causal RPC accounting differ."""
from pathlib import Path
import subprocess
p=Path('scripts/cp-crm-02d15-qualification.py')
assert subprocess.check_output(['git','hash-object',str(p)],text=True).strip()=='185ac6c9ecf58fabae2a2ae51235d422d0d75658'
s=p.read_text()
def one(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
s=s.replace('combined','clear')
one('import collections,json,math,sys,statistics as st','import collections,json,math,sys,statistics as st,os\nfrom cp_crm_02d21_identity_account import account,compare,sig')
a=s.index('def same_rpc(');b=s.index('def firstdiff(',a)
s=s[:a]+'''def same_rpc(a,b,label):
 # Causal association is available ONLY in instrumented functional contexts.
 # Timed contexts use untouched native transport and must have exact raw parity;
 # no background origin is inferred from a different observation.
 x,y=rpc_multiset(a),rpc_multiset(b)
 if a.parent.name=="functional":
  try:
   aa=last(a,"AUTH_IDENTITY_EVIDENCE ");bb=last(b,"AUTH_IDENTITY_EVIDENCE ")
   assert aa and bb and aa['calls']==last(a,"ALL_RPC_TIMELINE ") and bb['calls']==last(b,"ALL_RPC_TIMELINE ")
   u,v=account(aa['calls'],aa['origins'],aa['responses']),account(bb['calls'],bb['origins'],bb['responses'])
   compare(u,v);gate(label,True,{"rawLoadedBaseline":dict(u['rawLoaded']),"rawLoadedCandidate":dict(v['rawLoaded']),"rawFullBaseline":dict(u['raw']),"rawFullCandidate":dict(v['raw']),"matchedBaseline":u['matched'],"matchedCandidate":v['matched']})
  except AssertionError as exc:gate(label,False,str(exc))
 else:
  aa=last(a,"ALL_RPC_TIMELINE ");bb=last(b,"ALL_RPC_TIMELINE ")
  raw=lambda z:collections.Counter(sig(c) for c in z) if z is not None else None
  gate(label+" strict uninstrumented raw/full lifetime parity (indeterminate causal if mismatch)",x is not None and x==y and raw(aa) is not None and raw(aa)==raw(bb),{"baseline":dict(raw(aa) or {}),"candidate":dict(raw(bb) or {})})
'''+s[b:]
one('lane_status("functional",expected_logs);lane_status("timing",expected_timing)','lane_status("functional",expected_logs)\nif not os.environ.get("FUNCTIONAL_ONLY"):lane_status("timing",expected_timing)')
one('  data={a:[] for a in arms}','  if os.environ.get("FUNCTIONAL_ONLY"):continue\n  data={a:[] for a in arms}')
one('    gate(f"{n} {w} {p} {a} exact trusted result and native metrics",valid)','''    gate(f"{n} {w} {p} {a} exact trusted result and native metrics",valid)
    if a=="clear":
     marker=last(path,"CLEAR_TIMED_ATTEMPTS ")
     gate(f"{n} {w} {p} actual positive scoped Clear or exact 31 native fallback",bool(marker and len(marker["attempts"])==1 and marker["attempts"][0]["restored"]==(n==138) and len(marker["activations"])==(1 if n==138 else 0)),marker)''')
one('(root/"qualification-summary.json").write_text','(root/("functional-qualification-summary.json" if os.environ.get("FUNCTIONAL_ONLY") else "qualification-summary.json")).write_text')
p.with_name('cp-crm-02d21-qualification-generated.py').write_text(s)
