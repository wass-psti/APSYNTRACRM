"""02D.27 trace-only attribution. Never report traced measurements as qualification."""
import collections,json,sys,statistics
from pathlib import Path
root=Path(sys.argv[1])
out={'scope':'exact immutable 02D18 candidate; diagnostic causal attribution only','errors':[],'traces':[],'pairs':[]}
def get(log,marker):
 hits=[json.loads(l[len(marker):]) for l in log.read_text().splitlines() if l.startswith(marker)]
 assert len(hits)==1,(str(log),marker,len(hits))
 return hits[0]
def rpc(log):
 return collections.Counter(json.dumps({k:x.get(k) for k in ('rpc','args','receipt','loaded')},sort_keys=True) for x in get(log,'ALL_RPC_TIMELINE '))
def parse_trace(log,kind):
 tf=log.with_suffix('.trace.json')
 timeline=json.loads(Path(str(tf)+'.timeline.json').read_text());trace=json.loads(tf.read_text());events=trace['traceEvents']
 buffers=trace['metadata']['trace_processor_stats']['traced_buf'];assert buffers
 for b in buffers:
  assert b['bytes_written']<b['buffer_size'],('buffer full',b)
  assert not any(v for k,v in b.items() if k.startswith('data_loss_') or k in ('chunks_discarded','chunks_overwritten','bytes_overwritten','trace_writer_packet_loss','sequence_packet_loss')),('trace loss',b)
 records=timeline['events' if kind=='search' else 'records']
 name='kind' if kind=='search' else 'name';time='at' if kind=='search' else 'time'
 starts='aps-02d4-' if kind=='search' else 'aps-native-'
 marks={e['name']:e for e in events if e.get('name','').startswith(starts) and e.get('ph')=='I'}
 assert records and all(x['mark'] in marks for x in records),('missing marks',[x['mark'] for x in records if x['mark'] not in marks])
 anchor=marks[records[0]['mark']]
 origin=anchor['ts']-anchor['args']['data']['startTime']*1000
 assert max(abs((marks[x['mark']]['ts']-origin)/1000-x[time]) for x in records)<=1
 native=[e for e in events if e.get('pid')==anchor['pid'] and e.get('tid')==anchor['tid']]
 names=('RunTask','UpdateLayoutTree','Layout','Paint','PrePaint','FunctionCall','EventDispatch','TimerFire','Commit','CompositeLayers','FireAnimationFrame')
 def phase(a,b):
  assert b>=a,(a,b)
  low=origin+a*1000;high=origin+b*1000;details=[]
  for e in native:
   if e.get('name') not in names or e.get('ph')!='X':continue
   start=e['ts'];finish=start+e.get('dur',0)
   if start>=high or finish<=low:continue
   details.append({'name':e['name'],'startMs':(start-origin)/1000,'durationMs':e['dur']/1000,'overlapMs':(min(finish,high)-max(start,low))/1000,'args':e.get('args',{})})
  invalidations=[{'name':e['name'],'at':(e['ts']-origin)/1000,'args':e.get('args',{})} for e in native if 'Invalidation' in e.get('name','') and low<=e['ts']<=high]
  return {'ms':b-a,'overlapByTypeNotAdditive':{n:sum(x['overlapMs'] for x in details if x['name']==n) for n in {x['name'] for x in details}},'events':details,'invalidations':invalidations}
 return records,phase,[{'bytes':b['bytes_written'],'capacity':b['buffer_size']} for b in buffers]
def inspect(log,n,w,pair,arm,kind):
 m=get(log,'ACTUAL_BOARD_NOOP_SCREEN ');c=get(log,'CAUSAL_RESULT_TIMELINE ');cl=get(log,'NATIVE_CLEAR_PAINT ');end=get(log,'BOARD_TEAM_LAYOUT_MOUNT_PASS ')
 assert m['revision']=='28abeb023027bd789df421173a4e1a09ec7b6fa0' and m['total']==n and m['width']==w and m['run']==f'{pair}-{arm}' and m['totalLogical']==n and m['mode']==('candidate' if arm=='clear' else 'baseline')
 assert c['causal']['expected']==c['causal']['commitIds']==c['causal']['paintIds'] and cl['query']=='' and len(m['samples'])==17
 assert m['focus']=='search-board-items'
 records,phase,buffers=parse_trace(log,kind)
 result={'kind':kind,'n':n,'width':w,'pair':pair,'arm':arm,'bufferUsage':buffers,'trustedInputP95':m['eventToTwoFramesP95'],'trueResultMs':c['keyToTwoFrames'],'clearMs':cl['paintAt']-cl['click']['stamp'],'navMs':end['navigationMs'],'geometry':m['verticalGeometry'],'matchedIds':c['causal']['expected'],'rpcCounts':end['rpcCounts']}
 if kind=='search':
  keys=[x for x in records if x['kind']=='key'];assert len(keys)==17 and keys[-2]['key']=='1' and keys[-1]['key']=='3'
  pen=[x for x in records if x['kind']=='schedule' and x['query']=='Synthetic item 1'];assert len(pen)==1
  pid=pen[0]['id'];fired=[x for x in records if x['kind']=='fire' and x['id']==pid];ended=[x for x in records if x['kind']=='callback-end' and x['id']==pid]
  result['penultimateScheduled']=pen[0];result['penultimateFired']=fired;result['penultimateEnded']=ended
  # If tracing changed scheduling enough to cancel the prior callback, retain a
  # causal inconclusive failure; do not invent attribution.
  assert len(fired)==len(ended)==1,(fired,ended)
  final=keys[-1];assert final['eventStamp']<=final['at'] and abs(final['eventStamp']-c['causal']['keyStamp'])<=1
  result.update({'finalKeyQueueMs':final['at']-final['eventStamp'],'penultimateOverlapMs':max(0,min(ended[0]['at'],final['at'])-max(fired[0]['at'],final['eventStamp'])),'penultimateBoundaries':[x for x in records if x.get('callback')==pid or x.get('id')==pid]})
  result['phases']={'callback':phase(fired[0]['at'],ended[0]['at']),'afterCallbackBeforeFinalReceive':phase(ended[0]['at'],max(ended[0]['at'],final['at'])),'finalKeyQueue':phase(final['eventStamp'],final['at'])}
 else:
  def rec(name):return next(x for x in records if x['name']==name)
  click=rec('trusted-clear-click');begin=rec('render:board-start');finish=rec('render:board-end');commit=rec('exact-ids-commit');f2=rec('commit-second-frame')
  assert click['stamp']<=click['time']<=begin['time']<=finish['time']<=commit['time']<=f2['time']<=rec('fixture-clear-painted')['time']
  assert commit['ids']==f2['ids'] and len(commit['ids'])==31
  if arm=='clear':
   a=get(log,'CLEAR_TIMED_ATTEMPTS ');assert len(a['attempts'])==1 and a['attempts'][0]['restored'] is False and not a['activations']
   assert any(x['name']=='tryRestoreOrdinaryClear-end' for x in records)
   assert any(x['name']=='captureOrdinarySearchNoop-end' for x in records)
  result['spans']=[x for x in records if 'durationMs' in x]
  result['phases']={'queue':phase(click['stamp'],click['time']),'dispatchBeforeRender':phase(click['time'],begin['time']),'render':phase(begin['time'],finish['time']),'commit':phase(finish['time'],commit['time']),'commitToPaint':phase(commit['time'],f2['time']),'exactPaintToFixturePaint':phase(f2['time'],rec('fixture-clear-painted')['time'])}
 return result
for kind,n,pairs in [('search',138,[1]),('clear',31,[1,2])]:
 for w in [1440,390]:
  for pair in pairs:
   logs={a:root/kind/f'{n}-{w}-{pair}-{a}.log' for a in ['baseline','clear']}
   for arm,log in logs.items():
    try:out['traces'].append(inspect(log,n,w,pair,arm,kind))
    except Exception as e:out['errors'].append({'kind':kind,'n':n,'width':w,'pair':pair,'arm':arm,'error':repr(e)})
   try:
    b,c=[next(x for x in out['traces'] if x['kind']==kind and x['width']==w and x['pair']==pair and x['arm']==a) for a in logs]
    rb,rc=[rpc(x) for x in logs.values()]
    geometry= b['matchedIds']==c['matchedIds'] and b['geometry']==c['geometry']
    out['pairs'].append({'kind':kind,'width':w,'pair':pair,'geometry':geometry,'rawRpcExact':rb==rc,'baselineOnly':list((rb-rc).items()),'candidateOnly':list((rc-rb).items())})
   except Exception as e:out['errors'].append({'kind':kind,'width':w,'pair':pair,'parityError':repr(e)})
statuses=[x.split('\t') for x in (root/'status.tsv').read_text().splitlines()]
out['statuses']=statuses
out['passed']=not out['errors'] and len(out['traces'])==12 and len(out['pairs'])==6 and len(statuses)==12 and all(x[1]=='0' for x in statuses) and all(x['geometry'] and x['rawRpcExact'] for x in out['pairs'])
(root/'causal-summary.json').write_text(json.dumps(out,indent=2)+'\n')
compact={**out,'traces':[{**x,'phases':{k:{'ms':p['ms'],'overlapByTypeNotAdditive':p['overlapByTypeNotAdditive'],'invalidationCount':len(p['invalidations']),'invalidationReasons':dict(collections.Counter(str(v.get('args',{}).get('data',{}).get('reason','unspecified')) for v in p['invalidations']))} for k,p in x['phases'].items()}} for x in out['traces']]}
print(json.dumps(compact,indent=2));sys.exit(not out['passed'])
