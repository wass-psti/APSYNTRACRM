"""Clear-only trace report; no missing markers, buffer loss, or timing-lane exclusions."""
import collections,json,sys
from pathlib import Path
root=Path(sys.argv[1]);out={'scope':'138-row desktop exact Clear trace; diagnostic, not release acceptance','errors':[],'traces':[],'untraced':[],'rpcParity':[]}
def get(log,marker):
 hits=[json.loads(l[len(marker):]) for l in log.read_text().splitlines() if l.startswith(marker)]
 assert len(hits)==1,(log,marker,len(hits))
 return hits[0]
def rpc(log):
 return collections.Counter(json.dumps({k:x.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for x in get(log,'ALL_RPC_TIMELINE ') if x['loaded'])
def common(log,pair,arm):
 m=get(log,'ACTUAL_BOARD_NOOP_SCREEN ');c=get(log,'CAUSAL_RESULT_TIMELINE ');clear=get(log,'NATIVE_CLEAR_PAINT ');end=get(log,'BOARD_TEAM_LAYOUT_MOUNT_PASS ')
 assert m['total']==138 and m['width']==1440 and m['run']==f'{pair}-{arm}' and m['totalLogical']==138 and m['mode']==('candidate' if arm=='combined' else 'baseline')
 assert c['causal']['expected']==c['causal']['commitIds']==c['causal']['paintIds'] and clear['query']=='' and len(m['samples'])==17
 assert [x['offset'] for x in m['verticalGeometry']]==[110,90,50,0]
 return {'pair':pair,'arm':arm,'legacyClearMs':m['clearLatency'],'fixtureClearPaintMs':clear['paintAt']-clear['click']['stamp'],'navMs':end['navigationMs'],'geometry':m['verticalGeometry'],'p95':m['eventToTwoFramesP95'],'matchedIds':c['causal']['expected'],'rpcCounts':end['rpcCounts']}
def trace(log,pair,arm):
 result=common(log,pair,arm);tf=log.with_suffix('.trace.json');t=json.loads(Path(str(tf)+'.timeline.json').read_text());r=json.loads(tf.read_text());records=t['records'];events=r['traceEvents']
 def rec(name):return next(x for x in records if x['name']==name)
 assert rec('exact-ids-commit')['ids']==rec('commit-second-frame')['ids']==t['expected']
 buffers=r['metadata']['trace_processor_stats']['traced_buf']
 for b in buffers:
  assert b['bytes_written']<b['buffer_size'],('buffer full',b['bytes_written'],b['buffer_size'])
  assert not any(v for k,v in b.items() if k.startswith('data_loss_') or k in ('chunks_discarded','chunks_overwritten','bytes_overwritten','trace_writer_packet_loss','sequence_packet_loss')),('trace loss',b)
 marks={e['name']:e for e in events if e.get('name','').startswith('aps-native-') and e.get('ph')=='I'}
 assert all(x['mark'] in marks for x in records),('missing marks',[x['mark'] for x in records if x['mark'] not in marks])
 anchor=marks[rec('trusted-clear-click')['mark']]
 origin=anchor['ts']-anchor['args']['data']['startTime']*1000
 anchorError=max(abs((marks[x['mark']]['ts']-origin)/1000-x['time']) for x in records)
 assert anchorError<=1,anchorError
 click=rec('trusted-clear-click');begin=rec('render:board-start');end=rec('render:board-end');commit=rec('exact-ids-commit');f1=rec('commit-first-frame');f2=rec('commit-second-frame')
 assert click['stamp']<=click['time']<=begin['time']<=end['time']<=commit['time']<=f1['time']<=f2['time']
 assert rec('clear-trace-stop')['time']>=f2['time']
 spans=[x for x in records if 'durationMs' in x]
 if arm=='combined':assert any(x['name']=='captureOrdinarySearchNoop-end' for x in spans)
 else:assert not any(x['name'].startswith('captureOrdinarySearchNoop') for x in spans)
 names=('RunTask','UpdateLayoutTree','Layout','Paint','PrePaint','FunctionCall','EventDispatch','TimerFire','Commit','CompositeLayers','FireAnimationFrame')
 actual=[e for e in events if e.get('pid')==anchor['pid'] and e.get('tid')==anchor['tid'] and e.get('ph')=='X' and e.get('name') in names]
 def phase(a,b):
  low=origin+a*1000;high=origin+b*1000;details=[]
  for e in actual:
   start=e['ts'];finish=start+e.get('dur',0)
   if start>=high or finish<=low:continue
   details.append({'name':e['name'],'startMs':(start-origin)/1000,'durationMs':e['dur']/1000,'overlapMs':(min(finish,high)-max(start,low))/1000,'args':e.get('args',{})})
  return {'ms':b-a,'overlapByTypeNotAdditive':{n:sum(x['overlapMs'] for x in details if x['name']==n) for n in {x['name'] for x in details}},'events':details}
 windows={'queue':(click['stamp'],click['time']),'dispatchBeforeRender':(click['time'],begin['time']),'render':(begin['time'],end['time']),'commit':(end['time'],commit['time']),'commitToFirstFrame':(commit['time'],f1['time']),'firstToSecondFrame':(f1['time'],f2['time'])}
 result.update({'trueEventToExactCommitMs':commit['time']-click['stamp'],'trueEventToExactPaintMs':f2['time']-click['stamp'],'anchorErrorMs':anchorError,'bufferUsage':[{'bytes':b['bytes_written'],'capacity':b['buffer_size']} for b in buffers],'spans':spans,'phases':{k:phase(*v) for k,v in windows.items()}})
 return result
for lane in ('untraced','trace'):
 for pair in (1,2):
  for arm in ('baseline','combined'):
   log=root/lane/f'{pair}-{arm}.log'
   try:
    d=trace(log,pair,arm) if lane=='trace' else common(log,pair,arm)
    out['traces' if lane=='trace' else 'untraced'].append(d)
   except Exception as e:out['errors'].append({'lane':lane,'pair':pair,'arm':arm,'error':repr(e)})
  try:
   b=rpc(root/lane/f'{pair}-baseline.log');c=rpc(root/lane/f'{pair}-combined.log')
   x=next(q for q in out['traces' if lane=='trace' else 'untraced'] if q['pair']==pair and q['arm']=='baseline')
   y=next(q for q in out['traces' if lane=='trace' else 'untraced'] if q['pair']==pair and q['arm']=='combined')
   geometry=all(g['id']==h['id'] and g['offset']==h['offset'] and abs(g['scrollY']-h['scrollY'])<=1 for g,h in zip(x['geometry'],y['geometry'])) and x['matchedIds']==y['matchedIds']
   out['rpcParity'].append({'lane':lane,'pair':pair,'same':b==c,'geometry':geometry,'baselineOnly':list((b-c).items()),'combinedOnly':list((c-b).items())})
  except Exception as e:out['errors'].append({'lane':lane,'pair':pair,'rpcError':repr(e)})
statuses=[x.split('\t') for x in (root/'status.tsv').read_text().splitlines()]
out['statuses']=statuses
out['pass']=not out['errors'] and len(out['traces'])==len(out['untraced'])==4 and len(statuses)==8 and all(x[1]=='0' for x in statuses) and all(x['same'] and x['geometry'] for x in out['rpcParity'])
(root/'clear-summary.json').write_text(json.dumps(out,indent=2)+'\n')
compact={k:v for k,v in out.items() if k!='traces'}
compact['traces']=[{**{k:v for k,v in x.items() if k!='phases'},'phases':{k:{p:v for p,v in q.items() if p!='events'} for k,q in x['phases'].items()}} for x in out['traces']]
print(json.dumps(compact,indent=2))
sys.exit(not out['pass'])
