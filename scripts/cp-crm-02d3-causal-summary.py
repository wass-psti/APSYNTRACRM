"""Supplemental causal timing gates; original 20-gate A/A summary unchanged."""
import json, pathlib, statistics, sys
root=pathlib.Path(sys.argv[1])
def rows(path, pattern):
    out=[]
    for f in sorted(path.glob(pattern)):
        lines=f.read_text().splitlines()
        assert any(l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS ') for l in lines), f
        d=next(json.loads(l.split(' ',1)[1]) for l in lines if l.startswith('ACTUAL_BOARD_NOOP_SCREEN '))
        c=next((json.loads(l.split(' ',1)[1]) for l in lines if l.startswith('CAUSAL_RESULT_TIMELINE ')),None)
        d['causal']=c
        d['rpc']=next(json.loads(l.split(' ',1)[1]) for l in lines if l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS '))
        out.append(d)
    return out
trials=rows(root/'board-aa','02c6-aa-*.log'); overhead=rows(root/'overhead','overhead-*.log')
assert len(trials)==24 and len(overhead)==8
def test(a,b,metric,threshold):
    va=[metric(d) for d in a];vb=[metric(d) for d in b]
    ma=statistics.median(va);mb=statistics.median(vb)
    limit=threshold(ma);diff=abs(ma-mb)
    return {'a':va,'b':vb,'medianA':ma,'medianB':mb,'differenceMs':diff,'thresholdMs':limit,'pass':diff<=limit}
report={'trueResultGates':[],'observerOverheadChecks':[],'causalTrialBreakdown':[]}
for n in (138,31):
    for w in (1440,390):
        g=[d for d in trials if (d['total'],d['width'])==(n,w)]
        a=[d for d in g if d['run'].endswith('-A')];b=[d for d in g if d['run'].endswith('-B')]
        assert len(a)==len(b)==3 and all(d['causal'] for d in g)
        for name in ('keyToCommit','keyToTwoFrames'):
            result=test(a,b,lambda d:d['causal'][name],lambda ma:ma*.15)
            report['trueResultGates'].append({'total':n,'width':w,'metric':name,**result})
        for d in g:
            c=d['causal'];x=c['causal'];g0=c['lastGesture']
            report['causalTrialBreakdown'].append({'total':n,'width':w,'run':d['run'],'oldResultLatency':c['oldResultLatency'],'keyToCommit':c['keyToCommit'],'keyToTwoFrames':c['keyToTwoFrames'],
                'queue':x['keyReceivedAt']-x['keyStamp'],'inputAfterKey':x['inputAt']-x['keyReceivedAt'],'scheduleAfterInput':x['debounceScheduled']-x['inputAt'],'debounceWait':x['debounceFired']-x['debounceScheduled'],'renderRestore':x['commitAt']-x['debounceFired'],'twoFramesAfterCommit':x['secondFrame']-x['commitAt'],
                'lastSendEpoch':c['started']+g0['actualMs'],'lastAckEpoch':c['started']+g0['keyUpAck'],'allAckEpoch':c['lastDispatch'],'predicateEpoch':c['predicateAt'],'commitEpoch':x['origin']+x['commitAt'],'secondFrameEpoch':x['origin']+x['secondFrame'],'observerReadMs':x['overheadMs']})
for w in (1440,390):
    g=[d for d in overhead if d['width']==w];a=[d for d in g if d['run'].endswith('-A')];b=[d for d in g if d['run'].endswith('-B')]
    assert len(a)==len(b)==2 and all(d['causal'] is None for d in a) and all(d['causal'] for d in b)
    for metric in ('entryMs','eventToTwoFramesP95','resultLatency','clearLatency','verticalScroll'):
        get=lambda d:statistics.median(d[metric]) if metric=='verticalScroll' else d[metric]
        threshold=lambda ma:max(ma*.2,50) if metric=='eventToTwoFramesP95' else ma*.15
        report['observerOverheadChecks'].append({'width':w,'metric':metric,**test(a,b,get,threshold)})
    same=all(d['rpc']['rpcCounts']==g[0]['rpc']['rpcCounts'] and d['rpc']['coreArgs']==g[0]['rpc']['coreArgs'] for d in g)
    report['observerOverheadChecks'].append({'width':w,'metric':'exactRpcParity','pass':same})
readings=[d['causal']['causal']['overheadMs'] for d in trials+overhead if d['causal']]
report['observerReadMs']={'max':max(readings),'thresholdMs':2,'pass':max(readings)<=2}
report['pass']=all(x['pass'] for x in report['trueResultGates']+report['observerOverheadChecks']) and report['observerReadMs']['pass']
(root/'causal-summary.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
sys.exit(0 if report['pass'] else 1)
