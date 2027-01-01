"""Causal trace summary, no timing qualification or inferred causal claims."""
import collections,json,sys
from pathlib import Path
root=Path(sys.argv[1])
def loadlog(p,marker,multiple=False):
 hits=[json.loads(l[len(marker):]) for l in p.read_text().splitlines() if l.startswith(marker)]
 if multiple:return hits
 assert len(hits)==1,(p,marker,len(hits))
 return hits[0]
def rpc(log):
 return collections.Counter(json.dumps({k:x.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for x in loadlog(log,'ALL_RPC_TIMELINE ') if x['loaded'])
out={'scope':'trace attribution only; not latency release test','errors':[],'traces':[],'auth':[],'rpcParity':[]}
def trace(n,w,a):
 stem=root/'trace'/f'{n}-{w}-{a}'
 log=stem.with_suffix('.log');tf=stem.with_suffix('.trace.json')
 result=loadlog(log,'ACTUAL_BOARD_NOOP_SCREEN ');causal=loadlog(log,'CAUSAL_RESULT_TIMELINE ');clear=loadlog(log,'NATIVE_CLEAR_PAINT ')
 assert result['total']==n and result['width']==w and result['totalLogical']==n
 assert result['mode']==('candidate' if a=='combined' else 'baseline')
 assert len(result['samples'])==17 and len(result['verticalGeometry'])==4
 assert loadlog(log,'BOARD_TEAM_LAYOUT_MOUNT_PASS ') and loadlog(log,'NATIVE_CAUSAL_TRACE_CAPTURED ')
 timeline=json.loads(Path(str(tf)+'.timeline.json').read_text());records=timeline['records']
 def rec(name):return next(x for x in records if x['name']==name)
 assert rec('exact-ids-commit')['ids']==rec('commit-second-frame')['ids']==timeline['expected']
 raw=json.loads(tf.read_text());events=raw['traceEvents'] if isinstance(raw,dict) else raw
 marks={e['name']:e for e in events if e.get('name','').startswith('aps-native-') and e.get('ph')=='I'}
 anchor=marks[rec('trusted-clear-click')['mark']]
 origin=anchor['ts']-anchor['args']['data']['startTime']*1000
 assert all(x['mark'] in marks for x in records)
 def phase(start,end):
  low=origin+start*1000;high=origin+end*1000
  assert high>=low
  work=[]
  for e in events:
   if e.get('pid')!=anchor['pid'] or e.get('tid')!=anchor['tid'] or e.get('ph')!='X' or e.get('name') not in ('RunTask','UpdateLayoutTree','Layout','Paint','PrePaint','FunctionCall','EventDispatch','TimerFire','Commit','CompositeLayers'):continue
   begin=e['ts'];finish=begin+e.get('dur',0)
   if begin>=high or finish<=low:continue
   work.append({'name':e['name'],'durationMs':e['dur']/1000,'overlapMs':(min(high,finish)-max(low,begin))/1000,'startMs':(begin-origin)/1000,'args':e.get('args',{})})
  inv=[e for e in events if e.get('pid')==anchor['pid'] and e.get('tid')==anchor['tid'] and low<=e.get('ts',-1)<=high and 'invalidationtracking' in e.get('cat','').lower()]
  selectors=collections.Counter(s.get('selector','unknown') for e in inv for s in e.get('args',{}).get('data',{}).get('selectors',[]))
  totals={name:sum(x['overlapMs'] for x in work if x['name']==name) for name in {x['name'] for x in work}}
  return {'durationMs':(high-low)/1000,'overlapTotalsByEventTypeNotAdditive':totals,'events':work,'invalidationCounts':dict(collections.Counter(e.get('name') for e in inv)),'selectorCounts':dict(selectors)}
 click=rec('trusted-clear-click');commit=rec('exact-ids-commit');paint=rec('commit-second-frame');fixturePaint=rec('fixture-clear-painted')
 spans=[x for x in records if 'durationMs' in x]
 if a=='combined':assert any(x['name']=='captureOrdinarySearchNoop-end' and x['phase']=='clear' for x in spans)
 else:assert not any(x['name'].startswith('captureOrdinarySearchNoop') for x in spans)
 return {'total':n,'width':w,'arm':a,'trueClearEventToCommitMs':commit['time']-click['stamp'],'trueClearEventToPaintMs':paint['time']-click['stamp'],'fixtureClearPaintMs':clear['paintAt']-clear['click']['stamp'],'clearClickQueueMs':click['time']-click['stamp'],'spans':spans,'clear':phase(click['stamp'],paint['time']),'clearFixtureObservation':phase(paint['time'],fixturePaint['time']),'navigation':phase(rec('native-navigation-start')['time'],rec('native-navigation-painted')['time']),'legacyClearMs':result['clearLatency'],'trustedSearchResultPaintMs':causal['keyToTwoFrames'],'rpcCounts':loadlog(log,'BOARD_TEAM_LAYOUT_MOUNT_PASS ')['rpcCounts']}
for n in (138,31):
 for w in (1440,390):
  for a in ('baseline','combined'):
   try:out['traces'].append(trace(n,w,a))
   except Exception as e:out['errors'].append({'trace':[n,w,a],'error':repr(e)})
  try:
   b=rpc(root/'trace'/f'{n}-{w}-baseline.log');c=rpc(root/'trace'/f'{n}-{w}-combined.log')
   out['rpcParity'].append({'condition':[n,w],'same':b==c,'baselineOnly':list((b-c).items()),'combinedOnly':list((c-b).items())})
  except Exception as e:out['errors'].append({'rpc':[n,w],'error':repr(e)})
for a in ('baseline','combined'):
 try:
  log=root/'auth'/f'{a}.log'
  origins=loadlog(log,'AUTH_RPC_ORIGINS ');assert origins and all(x.get('stack') for x in origins)
  phases=[{'name':m,'at':loadlog(log,m+' ')['at']} for m in ('AUTH_PHASE_VIEWER_REENTER','AUTH_PHASE_VIEWER_SEARCH')]
  timeline=loadlog(log,'ALL_RPC_TIMELINE ')
  assert len(origins)==sum(x['rpc']=='wm_auth_access_context' for x in timeline)
  out['auth'].append({'arm':a,'phases':phases,'origins':origins,'calls':timeline,'contextDiagnostics':loadlog(log,'CONTEXT_DIAGNOSTICS '),'viewerPassed':bool(loadlog(log,'HEADING_VIEWER_SCOPE_PASS '))})
 except Exception as e:out['errors'].append({'auth':a,'error':repr(e)})
statuses=[x.split('\t') for x in (root/'status.tsv').read_text().splitlines()]
out['statuses']=statuses
out['pass']=not out['errors'] and len(out['traces'])==8 and len(out['auth'])==2 and all(x['viewerPassed'] for x in out['auth']) and len(statuses)==10 and all(x[1]=='0' for x in statuses) and all(x['same'] for x in out['rpcParity'])
(root/'causal-summary.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({'errors':out['errors'],'pass':out['pass'],'rpcParity':out['rpcParity'],'traces':[{'total':x['total'],'width':x['width'],'arm':x['arm'],'trueClearEventToCommitMs':x['trueClearEventToCommitMs'],'trueClearEventToPaintMs':x['trueClearEventToPaintMs'],'spans':x['spans'],'clear':x['clear']['overlapTotalsByEventTypeNotAdditive'],'navigation':x['navigation']['overlapTotalsByEventTypeNotAdditive']} for x in out['traces']],'auth':out['auth']},indent=2))
sys.exit(not out['pass'])
