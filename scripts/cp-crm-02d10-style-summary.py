"""Two-arm diagnostic only. Raw trace reason and mutation provenance, no speed certification."""
import collections,json,sys
from pathlib import Path
root=Path(sys.argv[1])
def records(p,prefix):
 return [json.loads(l[len(prefix):]) for l in p.read_text().splitlines() if l.startswith(prefix)]
def last(p,prefix):
 a=records(p,prefix);assert a,prefix;return a[-1]
def extract(arm):
 p=root/'trace'/f'138-390-{arm}.log';tf=p.with_suffix('.trace.json')
 raw=json.loads(tf.read_text());es=raw.get('traceEvents',raw) if isinstance(raw,dict) else raw
 timeline=json.loads(Path(str(tf)+'.timeline.json').read_text())
 marks={e['name']:e for e in es if e.get('ph')=='I' and e.get('name','').startswith('aps-02d4-')}
 ev=timeline['events'];anchor=marks[next(e for e in ev if e['kind']=='burst-start')['mark']]
 origin=anchor['ts']-anchor['args']['data']['startTime']*1000
 keys=[e for e in ev if e['kind']=='key'];assert len(keys)==17 and ''.join(k['key'] for k in keys)=='Synthetic item 13'
 final=keys[-1];low=origin+final['eventStamp']*1000;high=marks[final['mark']]['ts']
 mid=next(x for x in ev if x['kind']=='schedule' and x['query']=='Synthetic item 1')
 fire=marks[next(x for x in ev if x['kind']=='fire' and x['id']==mid['id'])['mark']]['ts']
 end=marks[next(x for x in ev if x['kind']=='callback-end' and x['id']==mid['id'])['mark']]['ts']
 bounds=[{'label':x['label'],'ts':marks[x['mark']]['ts'],'callback':x['callback']} for x in ev if x['kind']=='mutation-boundary' and x['callback']==mid['id']]
 def nearby(t):
  a=[x for x in bounds if x['ts']<=t];b=[x for x in bounds if x['ts']>=t]
  return {'preceding':a[-1]['label'] if a else None,'following':b[0]['label'] if b else None}
 def same(e):return e.get('pid')==anchor['pid'] and e.get('tid')==anchor['tid']
 def inv(e):return 'invalidat' in e.get('name','').lower() or 'invalidationtracking' in e.get('cat','').lower()
 related=[e for e in es if same(e) and inv(e) and fire<=e['ts']<=high]
 invalidations=[{'name':e['name'],'cat':e.get('cat'),'ts':e['ts'],'phase':e.get('ph'),'relativeToFireMs':(e['ts']-fire)/1000,'between':nearby(e['ts']),'args':e.get('args')} for e in related]
 tracked=[e for e in invalidations if 'invalidationtracking' in (e['name']+' '+str(e['cat'])).lower()]
 style=[]
 for e in es:
  if same(e) and e.get('ph')=='X' and e.get('name') in ('UpdateLayoutTree','Layout') and e['ts']<high and e['ts']+e.get('dur',0)>fire:
   style.append({'name':e['name'],'startRelativeToFireMs':(e['ts']-fire)/1000,'durationMs':e['dur']/1000,'queueOverlapMs':max(0,min(high,e['ts']+e['dur'])-max(low,e['ts']))/1000,'args':e.get('args')})
 mutations=[m for m in timeline.get('mutations',[]) if fire<=origin+m['at']*1000<=high]
 actual=last(p,'NARROW_TIMED_COMMITS ');causal=last(p,'CAUSAL_RESULT_TIMELINE ');mount=last(p,'BOARD_TEAM_LAYOUT_MOUNT_PASS ');calls=last(p,'ALL_RPC_TIMELINE ')
 assert [(c['count'],c['virtual']) for c in actual['commits']]==[(41,True),(1,False)]
 assert actual['window']['models']==[] and actual['window']['mounted']==[]
 assert [len(r['retained']) for r in actual['rowReuse']]==([11,1] if arm=='row' else [])
 assert causal['causal']['commitIds']==causal['causal']['expected']==causal['causal']['paintIds']
 assert causal['causal']['trustedKey'] and causal['causal']['trustedInput']
 assert mount['mounts']==1 and mount['rows']==56
 rpc=collections.Counter(json.dumps({k:c.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for c in calls if c.get('loaded'))
 all_rpc=collections.Counter(json.dumps({k:c.get(k) for k in ('rpc','args','receipt')},sort_keys=True) for c in calls)
 buckets=collections.Counter((m['boundary'],m['target'].get('area'),m['type'],m.get('attribute')) for m in mutations)
 result={'arm':arm,'finalKeyQueueMs':(high-low)/1000,'priorCallbackMs':(end-fire)/1000,'styleLayout':style,'sourceBoundaries':bounds,'mutationBuckets':[{'boundary':k[0],'area':k[1],'type':k[2],'attribute':k[3],'count':v} for k,v in buckets.items()],'mutations':mutations,'rawInvalidationEvents':invalidations,'trackedInvalidations':len(tracked),'trackingExamples':tracked[:12],'trackingEventNames':dict(collections.Counter(x['name'] for x in tracked)),'traceCategoryPresence':dict(collections.Counter(e.get('cat','') for e in es if 'invalidationtracking' in e.get('cat','').lower())),'retainedCounts':[len(r['retained']) for r in actual['rowReuse']],'ownershipCaution':'Source boundary proximity is not exclusive causation. Only trace reasons/selectors as emitted by Chromium are evidence. No speed gate or product acceptance.'}
 assert bounds and mutations,'source mutation markers missing'
 return result,rpc,all_rpc
out={'scope':'two synthetic 138-item phone-sized candidate traces; no release acceptance','arms':{},'errors':{},'passed':False}
rpcs={};all_rpcs={}
for arm in ('group','row'):
 try:out['arms'][arm],rpcs[arm],all_rpcs[arm]=extract(arm)
 except Exception as e:out['errors'][arm]=repr(e)
try:
 status=[x.split('\t') for x in (root/'trace/status.tsv').read_text().splitlines()]
 out['status']=status
 assert len(status)==2 and all(len(x)==2 and x[1]=='0' for x in status)
except Exception as e:out['errors']['status']=repr(e)
if len(rpcs)==2:
 out['rpcExactParity']=rpcs['group']==rpcs['row'];out['rpcDelta']={'groupOnly':list((rpcs['group']-rpcs['row']).items()),'rowOnly':list((rpcs['row']-rpcs['group']).items())}
if len(all_rpcs)==2:
 out['allRpcExactParity']=all_rpcs['group']==all_rpcs['row'];out['allRpcDelta']={'groupOnly':list((all_rpcs['group']-all_rpcs['row']).items()),'rowOnly':list((all_rpcs['row']-all_rpcs['group']).items())}
out['trackingAvailable']=len(out['arms'])==2 and all(x['trackedInvalidations']>0 for x in out['arms'].values())
out['passed']=not out['errors'] and out.get('rpcExactParity',False) and out['trackingAvailable']
(root/'style-invalidation-summary.json').write_text(json.dumps(out,indent=2)+'\n')
print(json.dumps({**out,'arms':{a:{k:v for k,v in d.items() if k not in ('mutations','rawInvalidationEvents')} for a,d in out['arms'].items()}},indent=2))
sys.exit(0 if out['passed'] else 1)
