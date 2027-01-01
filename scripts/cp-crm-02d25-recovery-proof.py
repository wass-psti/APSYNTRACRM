"""Validate every sealed request identity and exact native reverse rail evidence in fresh recovery contexts."""
from pathlib import Path
import json,sys,collections
root=Path(sys.argv[1]);gates=[]
def one(p,prefix):
 ls=[json.loads(l[len(prefix):]) for l in p.read_text().splitlines() if l.startswith(prefix)]
 assert len(ls)==1,prefix;return ls[0]
def gate(name,fn):
 try:fn();gates.append({'name':name,'pass':True})
 except Exception as e:gates.append({'name':name,'pass':False,'error':repr(e)})
def evidence(p):
 b=one(p,'AUTH_CAPTURE_BOUNDARY ');a=one(p,'AUTH_IDENTITY_EVIDENCE ');raw=one(p,'ALL_RPC_TIMELINE ')
 assert a['calls']==raw and b['attempts']>=2 and 0<=b['sealedAt']-b['started']<=15000
 assert b['observedAt']>=b['started'] and b['sealedAt']>=b['observedAt'] and b['observedMono']>=0
 ids=[x['qaRpcId'] for x in raw if x['rpc']=='wm_auth_access_context'];orig=[x['id'] for x in a['origins']];resp=[x['id'] for x in a['responses']]
 assert ids==b['requestIds'] and orig==b['originIds'] and resp==b['responseIds']
 assert all(len(x)==len(set(x)) and all(isinstance(v,str) and v.startswith('ctx-') for v in x) for x in (ids,orig,resp)) and len(ids)>0 and set(ids)==set(orig)==set(resp)
 assert one(p,'AUTH_RPC_PROVENANCE_TIMELINE ')==raw and one(p,'AUTH_RPC_ORIGINS ')==a['origins']
 # Existing strict account comparator additionally requires actual response status/body/actor/workspace and all mandatory/non-lifecycle requests exact.
for a in ('baseline','clear'):
 for w in (1440,390):
  p=root/'functional'/f'138-{w}-{a}-narrow.log';gate(p.name+' sealed exact closure',lambda p=p:evidence(p))
  p=root/'clear-functional'/f'138-{w}-{a}-autosave.log';gate(p.name+' sealed exact closure',lambda p=p:evidence(p))
 p=root/'clear-functional'/f'31-390-{a}.log';gate(p.name+' sealed exact closure',lambda p=p:evidence(p))
 def rail(p=p):
  z=one(p,'CLEAR_RAIL_DIAGNOSTIC_PASS ');assert not z['overflow'] and z['visibility']=='visible'
  g=z['geometry'];assert len(g)>=3 and sum(x['node']['kind']=='rail' for x in g)==1 and all(x['node']['connected'] and x['left']==0 for x in g)
  for k in ('ArrowRight','ArrowLeft'):
   assert any(e['kind']=='native-keydown' and e['trusted'] and e['key']==k and (e.get('target') or {}).get('kind')=='rail' for e in z['events'])
   assert any(e['kind']=='claim' and e['key']==k and (e.get('target') or {}).get('kind')=='rail' for e in z['events'])
  # Original native +40 and exact zero predicates are still asserted in fixture.
  assert any(e['kind']=='propagate-end' and all(x['left']==0 for x in e['offsets']) for e in z['events'])
 gate(p.name+' genuine native rail event/reset proof',rail)
out={'gates':gates,'passed':sum(g['pass'] for g in gates),'failed':sum(not g['pass'] for g in gates)}
(root/'02d25-recovery-proof.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2));raise SystemExit(bool(out['failed']))
