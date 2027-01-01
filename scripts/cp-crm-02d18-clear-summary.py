"""Targeted Clear proof screen on exact three arms. Not 48-pair release evidence."""
import collections,json,sys
from pathlib import Path
root=Path(sys.argv[1]);arms=('baseline','combined','clear');out={'scope':'targeted synthetic full-app Clear screen; not release qualification','gates':[],'conditions':{}}
def gate(name,ok,detail=None):out['gates'].append({'name':name,'passed':bool(ok),'detail':detail})
def rows(log,prefix):
 try:return [json.loads(l[len(prefix):]) for l in log.read_text().splitlines() if l.startswith(prefix)]
 except (OSError,ValueError):return []
def one(log,prefix):
 hits=rows(log,prefix);return hits[0] if len(hits)==1 else None
def rpc(log,prefix):
 xs=one(log,prefix)
 if xs is None:return None
 return collections.Counter(json.dumps({k:x.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for x in xs if x.get('loaded'))
def same(a,b,label,prefix='ALL_RPC_TIMELINE '):
 x,y=rpc(a,prefix),rpc(b,prefix)
 gate(label,x is not None and y is not None and x==y,{'baseOnly':list((x-y).items()) if x is not None and y is not None else None,'candidateOnly':list((y-x).items()) if x is not None and y is not None else None})
expected=[f'artifacts/functional/{n}-{w}-{a}.log' for n in (138,31) for w in (1440,390) for a in arms]+[f'artifacts/functional/138-{w}-complex.log' for w in (1440,390)]+[f'artifacts/functional/138-{w}-{a}-autosave.log' for w in (1440,390) for a in arms]
timing=[f'artifacts/timing/{n}-{w}-{a}.log' for n in (138,31) for w in (1440,390) for a in arms]
for lane,paths in [('functional',expected),('timing',timing)]:
 try:states=[l.split('\t') for l in (root/lane/'status.tsv').read_text().splitlines()]
 except OSError:states=[]
 gate(lane+' all exact lanes complete',len(states)==len(paths) and {s[0] for s in states}==set(paths) and all(len(s)==2 and s[1]=='0' for s in states),states)
for n in (138,31):
 for w in (1440,390):
  base=root/'functional'/f'{n}-{w}-baseline.log';initial=one(base,'CLEAR_INITIAL_CANONICAL ')
  results={};timed={}
  for a in arms:
   log=root/'functional'/f'{n}-{w}-{a}.log'
   first=one(log,'CLEAR_INITIAL_CANONICAL ');proofs=rows(log,'CLEAR_RESTORATION_PROOF ')
   gate(f'{n} {w} {a} exact initial and two restored canonical snapshots',initial is not None and first==initial and len(proofs)==2 and all(p.get('canonical')==initial for p in proofs))
   positive=a=='clear' and n==138
   gate(f'{n} {w} {a} actual restored identity and registry/fallback',len(proofs)==2 and all(p.get('positive')==positive and (all(p['proof'].get(k) for k in ('shell','content','input','A','head','add','heading','scroll','B','BRows','rail')) and p['proof']['mountDelta']==0 and len(p['proof']['activations'])==1 and p['proof']['attempts'][0]['restored'] if positive else not p['proof']['inputConnected'] and not p['proof']['activations']) for p in proofs))
   control=one(log,'CLEAR_RESTORED_NATIVE_CONTROLS_PASS ');fallback=one(log,'CLEAR_SELECTED_FALLBACK_PASS ');readOnly=one(log,'CLEAR_READ_ONLY_RPC_TIMELINE ')
   gate(f'{n} {w} {a} actual restored editor, rail, scroll and selection',bool(control and all(control[k] for k in ('editorDiscard','vertical','rail','selection')) and fallback and not fallback['inputConnected'] and not fallback['activations']))
   gate(f'{n} {w} {a} independent controls have zero writes',readOnly is not None and not any('wm_set_board_cell' in c['rpc'] for c in readOnly))
   if a!='baseline':
    same(base,log,f'{n} {w} {a} exact prewrite loaded RPC','CLEAR_READ_ONLY_RPC_TIMELINE ')
    same(base,log,f'{n} {w} {a} exact full loaded read-only RPC')
   results[a]={'proofs':proofs,'controls':control,'fallback':fallback,'readOnly':readOnly}
   p=root/'timing'/f'{n}-{w}-{a}.log'
   m=one(p,'ACTUAL_BOARD_NOOP_SCREEN ');c=one(p,'CAUSAL_RESULT_TIMELINE ');cl=one(p,'NATIVE_CLEAR_PAINT ');end=one(p,'BOARD_TEAM_LAYOUT_MOUNT_PASS ')
   valid=bool(m and c and cl and end and m['total']==n and m['width']==w and m['totalLogical']==n and len(m['samples'])==17 and c['causal']['expected']==c['causal']['commitIds']==c['causal']['paintIds'] and cl['query']=='')
   gate(f'{n} {w} {a} exact trusted timing evidence',valid)
   if valid:timed[a]={**m,'keyToCommit':c['keyToCommit'],'keyToTwoFrames':c['keyToTwoFrames'],'clearTruePaint':cl['paintAt']-cl['click']['stamp'],'navigationMs':end['navigationMs']}
   if a=='clear':
    marker=one(p,'CLEAR_TIMED_ATTEMPTS ')
    gate(f'{n} {w} actual timed local Clear or exact fallback',bool(marker and len(marker['attempts'])==1 and marker['attempts'][0]['restored']==(n==138) and len(marker['activations'])==(1 if n==138 else 0)),marker)
   if a!='baseline':same(root/'timing'/f'{n}-{w}-baseline.log',p,f'{n} {w} {a} exact timed loaded RPC')
  out['conditions'][f'{n}-{w}']={'functional':results,'timing':timed}
  if len(timed)==3:
   y=timed['clear'];gate(f'{n} {w} new candidate trusted p95 <100ms',y['eventToTwoFramesP95']<100,y['eventToTwoFramesP95'])
   for ref in ('baseline','combined'):
    x=timed[ref]
    for k in ('entryMs','keyToCommit','keyToTwoFrames','clearLatency','clearTruePaint','navigationMs'):
     gate(f'{n} {w} clear vs {ref} {k} no slowdown',y[k]<=x[k],{'reference':x[k],'candidate':y[k]})
    gate(f'{n} {w} clear vs {ref} every scroll destination no slowdown',len(x['verticalScroll'])==len(y['verticalScroll'])==4 and all(b<=a for a,b in zip(x['verticalScroll'],y['verticalScroll'])),{'reference':x['verticalScroll'],'candidate':y['verticalScroll']})
  else:gate(f'{n} {w} complete three-arm timing screens',False)
for w in (1440,390):
 base=root/'functional'/f'138-{w}-baseline-autosave.log'
 reference=one(base,'CLEAR_INITIAL_CANONICAL ')
 for a in arms:
  log=root/'functional'/f'138-{w}-{a}-autosave.log'
  initial=one(log,'CLEAR_INITIAL_CANONICAL ');proof=one(log,'CLEAR_RESTORATION_PROOF ');owner=one(log,'CLEAR_REACTIVATED_AUTOSAVE_OWNER ');activation=one(log,'CLEAR_AUTOSAVE_EDITOR_OWNERSHIP_PASS ');saved=one(log,'CLEAR_RESTORED_AUTOSAVE_PASS ');readOnly=one(log,'CLEAR_READ_ONLY_RPC_TIMELINE ')
  positive=a=='clear'
  gate(f'{w} {a} fresh Clear-to-autosave canonical proof',bool(reference and initial==reference and proof and proof['canonical']==reference and proof['positive']==positive and (proof['proof']['inputConnected'] and proof['proof']['mountDelta']==0 and len(proof['proof']['activations'])==1 if positive else not proof['proof']['inputConnected'] and not proof['proof']['activations'])))
  gate(f'{w} {a} direct restored virtual model ownership before first interaction',bool(owner and owner['connected'] and owner['virtual']=='true' and owner['count']=='131' and owner['activated']==(1 if positive else 0) and len(owner['models'])==len(owner['mounted'])==1 and owner['models']==owner['mounted']))
  keys=('table','body','row','input','rail','mountsUnchanged','activationsUnchanged')
  gate(f'{w} {a} same restored native model and connected row at editor activation',bool(activation and all(activation['beforeOwner'][k] and activation['activatedOwner'][k] for k in keys) and activation['beforeOwner']['formInsideRow'] is None and activation['activatedOwner']['formInsideRow'] and activation['beforeOwner']['model']['models']==activation['activatedOwner']['model']['models']==owner['models']))
  gate(f'{w} {a} zero writes before editor and actual changed-once unchanged-zero CAS',bool(readOnly is not None and not any('wm_set_board_cell' in c['rpc'] for c in readOnly) and saved and saved['changed']==1 and saved['unchanged']==0 and len(saved['writes'])==1 and saved['persisted']=='Restored model synthetic edit'))
  if a!='baseline':
   same(base,log,f'{w} {a} direct autosave exact prewrite loaded RPC','CLEAR_READ_ONLY_RPC_TIMELINE ')
   same(base,log,f'{w} {a} direct autosave exact full loaded RPC')
  out['conditions'][f'138-{w}']['functional'][a]['directRestoredAutosave']={'proof':proof,'owner':owner,'editorOwnership':activation,'saved':saved}
for w in (1440,390):
 p=root/'functional'/f'138-{w}-complex.log'
 gate(f'{w} retained prior complex workflow and viewer scope/fallback',all(one(p,m) is not None for m in ('HEADING_REUSE_EXACT_PASS ','ROW_REUSE_EXACT_PASS ','HEADING_OPEN_DEFER_OBSERVED ','HEADING_OPEN_FALLBACK_PASS ','NARROW_EDITOR_PASS ','NARROW_FALLBACK_PASS ','NARROW_ROUTE_PASS ','HEADING_VIEWER_SCOPE_PASS ','BOARD_TEAM_LAYOUT_MOUNT_PASS ')))
gate('69 exact source contracts', 'TOTAL_EXACT_SOURCE_CONTRACTS 69' in (root/'source-contract.log').read_text())
failed=[g for g in out['gates'] if not g['passed']]
out['passedGates']=len(out['gates'])-len(failed);out['failedGates']=len(failed)
(root/'clear-screen-summary.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({'passed':out['passedGates'],'failed':len(failed),'failedGates':failed,'timings':{k:{a:{m:d[m] for m in ('eventToTwoFramesP95','keyToCommit','keyToTwoFrames','clearLatency','clearTruePaint','entryMs','navigationMs','verticalScroll')} for a,d in v['timing'].items()} for k,v in out['conditions'].items()}},indent=2))
sys.exit(1 if failed else 0)
