"""Exact same-source calibration. Only the result clock is replaced; legacy clock remains diagnostic."""
import json, math, statistics as st, sys
from pathlib import Path
root=Path(sys.argv[1])
trials={}
errors=[]
expected_revision='96770ac4e085be629144c8465fe48bf8b6333f8b'
status={}
for l in (root/'status.tsv').read_text().splitlines():
    p,s=l.split('\t'); status[Path(p).name]=int(s)
for total in (138,31):
  for width in (1440,390):
    for pair in (1,2,3):
      for arm in 'AB':
        f=root/f'02c6-aa-{total}-{width}-{pair}-{arm}.log'
        try:
          assert status[f.name]==0
          lines=f.read_text().splitlines()
          def get(marker):
            hits=[json.loads(l.split(' ',1)[1]) for l in lines if l.startswith(marker+' ')]
            assert len(hits)==1, marker
            return hits[0]
          d=get('ACTUAL_BOARD_NOOP_SCREEN'); c=get('CAUSAL_RESULT_TIMELINE'); e=get('BOARD_TEAM_LAYOUT_MOUNT_PASS')
          assert d['revision']==expected_revision and d['mode']=='baseline'
          assert (d['total'],d['width'],d['run'])==(total,width,f'{pair}-{arm}')
          assert len(d['samples'])==17 and len(d['verticalScroll'])==4
          assert [x['offset'] for x in d['verticalGeometry']]==([110,90,50,0] if total==138 else [20,15,5,0])
          assert all(0<=x['scrollY']<=x['maxScrollY']+1 for x in d['verticalGeometry'])
          clear=get('NATIVE_CLEAR_PAINT'); assert clear['query']=='' and clear['paintAt']>=clear['click']['receive']>=clear['click']['stamp']
          d['clearTruePaintMs']=clear['paintAt']-clear['click']['stamp']
          assert d['totalLogical']==total and c['causal']['overheadMs']<=2
          assert c['causal']['trustedKey'] and c['causal']['trustedInput']
          assert c['causal']['commitIds']==c['causal']['paintIds']==c['causal']['expected']
          assert c['keyToTwoFrames']>=c['keyToCommit']>=120
          assert c['oldResultLatency']==d['resultLatency']
          calls=get('ALL_RPC_TIMELINE'); diag=get('CONTEXT_DIAGNOSTICS')
          host=[]
          for moment in ('before','after'):
            line=next(x for x in Path(str(f)+'.host-'+moment).read_text().splitlines() if x.startswith('cpu '))
            host.append([int(j) for j in line.split()[1:9]])
          delta=[b-a for a,b in zip(*host)]
          d.update(causal=c,navigationMs=e['navigationMs'],rpcCounts=e['rpcCounts'],coreArgs=e['coreArgs'],loadedRpc=[{'rpc':x['rpc'],'args':x['args']} for x in calls if x['loaded']],allRpcTimeline=calls,contextDiagnostics=diag,hostStealPercent=100*delta[7]/sum(delta),maxDispatchDelayMs=max(x['delayMs'] for x in d['dispatchCadence']))
          trials[(total,width,pair,arm)]=d
        except Exception as exc:
          errors.append({'trial':f.name,'error':repr(exc)})
report={'revision':expected_revision,'expectedTrials':24,'completedTrials':len(trials),'errors':errors,'original20':[],'supplementalTrue8':[],'nativeSupplemental20':[],'rpcParity':[],'legacyAckDiagnostic':[],'rawTrials':list(trials.values())}
def gate(total,width,metric,getter,fraction=.15,floor=0):
    keys=[(total,width,p,arm) for p in (1,2,3) for arm in 'AB']
    if not all(k in trials for k in keys):
        return dict(total=total,width=width,metric=metric,missing=True,pass_=False)
    v={arm:[getter(trials[total,width,p,arm]) for p in (1,2,3)] for arm in 'AB'}
    med={arm:st.median(v[arm]) for arm in 'AB'}
    delta=abs(med['A']-med['B']); limit=max(floor,med['A']*fraction)
    return dict(total=total,width=width,metric=metric,trials=v,medians=med,differenceMs=delta,thresholdMs=limit,pass_=delta<=limit)
for n in (138,31):
  for w in (1440,390):
    for metric,getter,fraction,floor in [
       ('entryMs',lambda d:d['entryMs'],.15,0),
       ('eventToTwoFramesP95',lambda d:d['eventToTwoFramesP95'],.2,50),
       ('trustedKeyToExactResultPaint',lambda d:d['causal']['keyToTwoFrames'],.15,0),
       ('clearLatency',lambda d:d['clearLatency'],.15,0),
       ('verticalScroll',lambda d:st.median(d['verticalScroll']),.15,0)]:
      report['original20'].append(gate(n,w,metric,getter,fraction,floor))
    for metric in ('keyToCommit','keyToTwoFrames'):
      report['supplementalTrue8'].append(gate(n,w,metric,lambda d,m=metric:d['causal'][m]))
    report['nativeSupplemental20'].append(gate(n,w,'navigationMs',lambda d:d['navigationMs']))
    for i in range(4):
      report['nativeSupplemental20'].append(gate(n,w,f'verticalDestination{i}',lambda d,i=i:d['verticalScroll'][i]))
    report['legacyAckDiagnostic'].append(gate(n,w,'legacyAckToPredicate',lambda d:d['resultLatency']))
    group=[trials[n,w,p,a] for p in (1,2,3) for a in 'AB' if (n,w,p,a) in trials]
    parity=len(group)==6 and all(d['rpcCounts']==group[0]['rpcCounts'] and d['coreArgs']==group[0]['coreArgs'] and sorted(json.dumps(x,sort_keys=True) for x in d['loadedRpc'])==sorted(json.dumps(x,sort_keys=True) for x in group[0]['loadedRpc']) for d in group)
    geometry=len(group)==6 and all(all(a['id']==b['id'] and abs(a['scrollY']-b['scrollY'])<=1 for a,b in zip(d['verticalGeometry'],group[0]['verticalGeometry'])) for d in group)
    report['rpcParity'].append(dict(total=n,width=w,exactRpcParity=parity,exactScrollGeometry=geometry,pass_=parity and geometry))
for name in ('original20','supplementalTrue8','nativeSupplemental20','rpcParity'):
    report[name+'Passed']=sum(x['pass_'] for x in report[name])
report['pass']=not errors and all(x['pass_'] for name in ('original20','supplementalTrue8','nativeSupplemental20','rpcParity') for x in report[name])
(root/'calibration-summary.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps({k:v for k,v in report.items() if k!='rawTrials'},indent=2))
sys.exit(0 if report['pass'] else 1)
