"""Focused affected-lane diagnostic. Does not qualify performance or alter release gates."""
from pathlib import Path
import collections,json,sys
root=Path(sys.argv[1]);arms=('baseline','combined','clear')
out={'scope':'synthetic affected functional lanes only; 02D.18 timing remains FAILED','gates':[],'lanes':{}}
def gate(name,ok,detail=None):
 out['gates'].append({'name':name,'passed':bool(ok),'detail':detail})
def rows(log,prefix):
 return [json.loads(l[len(prefix):]) for l in log.read_text().splitlines() if l.startswith(prefix)]
def one(log,prefix):
 hits=rows(log,prefix);return hits[0] if len(hits)==1 else None
def counter(xs,loaded=False):
 return collections.Counter(json.dumps({k:x.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for x in xs if not loaded or x.get('loaded')) if xs is not None else None
def same(a,b,label,loaded=False):
 x,y=counter(a,loaded),counter(b,loaded)
 gate(label,x is not None and y is not None and x==y,{'baseOnly':list((x-y).items()) if x is not None and y is not None else None,'candidateOnly':list((y-x).items()) if x is not None and y is not None else None})
conditions=((138,390,''),(31,1440,''),(138,1440,'-autosave'),(138,390,'-autosave'))
expected=[f'artifacts/functional/{n}-{w}-{a}{suffix}.log' for n,w,suffix in conditions for a in arms]
states=[l.split('\t') for l in (root/'functional/status.tsv').read_text().splitlines()]
gate('exact 12 predeclared independent lanes',len(states)==len(expected) and {s[0] for s in states}==set(expected))
gate('all executions pass including original strict zero-request phase assertion',all(s[1]=='0' for s in states),states)
for n,w,suffix in conditions:
 baseline=root/'functional'/f'{n}-{w}-baseline{suffix}.log'
 reference=one(baseline,'CLEAR_INITIAL_CANONICAL ')
 base_pre=one(baseline,'CLEAR_READ_ONLY_RPC_TIMELINE ');base_full=one(baseline,'ALL_RPC_TIMELINE ')
 for arm in arms:
  log=root/'functional'/f'{n}-{w}-{arm}{suffix}.log';label=f'{n}/{w}/{arm}{suffix}';positive=arm=='clear' and n==138
  initial=one(log,'CLEAR_INITIAL_CANONICAL ');proofs=rows(log,'CLEAR_RESTORATION_PROOF ');phases=rows(log,'CLEAR_RPC_PHASE ')
  pre=one(log,'CLEAR_READ_ONLY_RPC_TIMELINE ');full=one(log,'ALL_RPC_TIMELINE ')
  failure=one(log,'AUTH_RPC_ORIGINS_FAILURE ');origins=one(log,'AUTH_RPC_ORIGINS ')
  # Preserve the failure's complete lifetime even if the original assertion failed.
  if full is None and failure:full=failure['calls']
  if origins is None and failure:origins=failure['origins']
  count=1 if suffix else 2
  gate(label+' exact native initial/restored canonical',reference is not None and initial==reference and len(proofs)==count and all(p['canonical']==reference for p in proofs))
  gate(label+' actual identity & model/fallback',len(proofs)==count and all(p['positive']==positive and (all(p['proof'].get(k) for k in ('shell','content','input','A','head','add','heading','scroll','B','BRows','rail')) and p['proof']['mountDelta']==0 and len(p['proof']['activations'])==1 and p['proof']['attempts'][0]['restored'] if positive else not p['proof']['inputConnected'] and not p['proof']['activations']) for p in proofs))
  gate(label+' original strict zero RPC in each full Clear phase',len(phases)==count and all(p['before']==p['end'] and not p['calls'] for p in phases),phases)
  gate(label+' complete observed caller origin stack and timeline',origins is not None and full is not None and all(o.get('stack') and o.get('source') is not None and o.get('generation') is not None and isinstance(o.get('at'),(int,float)) for o in origins))
  gate(label+' zero writes before editor',pre is not None and not any('wm_set_board_cell' in c['rpc'] for c in pre))
  if arm!='baseline':
   same(base_pre,pre,label+' original strict loaded prewrite RPC',True)
   same(base_full,full,label+' original strict loaded full RPC',True)
   same(base_pre,pre,label+' full-lifetime prewrite RPC')
   same(base_full,full,label+' full-lifetime total RPC')
  owner=one(log,'CLEAR_REACTIVATED_AUTOSAVE_OWNER ');activation=one(log,'CLEAR_AUTOSAVE_EDITOR_OWNERSHIP_PASS ');saved=one(log,'CLEAR_RESTORED_AUTOSAVE_PASS ');response=one(log,'CLEAR_AUTOSAVE_CONFIRMED_RESPONSE ')
  if suffix:
   gate(label+' direct restored virtual model ownership',bool(owner and owner['connected'] and owner['virtual']=='true' and owner['count']=='131' and owner['activated']==(1 if positive else 0) and len(owner['models'])==len(owner['mounted'])==1 and owner['models']==owner['mounted']))
   keys=('table','body','row','input','rail','mountsUnchanged','activationsUnchanged')
   gate(label+' exact owner through actual editor activation',bool(owner and activation and all(activation['beforeOwner'][k] and activation['activatedOwner'][k] for k in keys) and activation['beforeOwner']['formInsideRow'] is None and activation['activatedOwner']['formInsideRow'] and activation['beforeOwner']['model']['models']==activation['activatedOwner']['model']['models']==owner['models']))
   gate(label+' actual CAS response, persisted, clear pending marker, unchanged timeout',bool(response and response['status']==200 and response['settled'] and response['persisted']=='Restored model synthetic edit' and response['elapsed']<=15000),response)
   gate(label+' exact one changed CAS and zero unchanged',bool(saved and saved['changed']==1 and saved['unchanged']==0 and len(saved['writes'])==1 and saved['persisted']=='Restored model synthetic edit'),saved)
  else:
   control=one(log,'CLEAR_RESTORED_NATIVE_CONTROLS_PASS ');fallback=one(log,'CLEAR_SELECTED_FALLBACK_PASS ')
   gate(label+' restored editor rail scroll selection and selected native fallback',bool(control and all(control[k] for k in ('editorDiscard','vertical','rail','selection')) and fallback and not fallback['inputConnected'] and not fallback['activations']))
  # Timestamped observed stack candidates, not an assumption of origin or a waiver.
  phase_reports=[]
  for phase in phases:
   calls=phase['calls'];matched=[]
   for c in calls:
    if c['rpc']=='wm_auth_access_context':
     matched.append({'call':c,'originsBeforeCallWithin100ms':[o for o in origins or [] if 0<=c['at']-o['at']<=100]})
   phase_reports.append({'phase':phase,'matchedAuthOriginCandidates':matched})
  out['lanes'][label]={'phases':phase_reports,'origins':origins,'prewrite':pre,'full':full,'response':response,'owner':owner,'editorOwnership':activation,'saved':saved}
out['passed']=sum(g['passed'] for g in out['gates']);out['failed']=len(out['gates'])-out['passed']
(root/'functional-provenance-summary.json').write_text(json.dumps(out,indent=2))
print(json.dumps({'passed':out['passed'],'failed':out['failed'],'failedGates':[g for g in out['gates'] if not g['passed']],'phaseEvidence':{k:v['phases'] for k,v in out['lanes'].items()}},indent=2))
raise SystemExit(bool(out['failed']))
