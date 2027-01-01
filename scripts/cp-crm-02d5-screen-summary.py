"""One paired actual-app screening run: not release acceptance."""
import json,pathlib,statistics,sys
root=pathlib.Path(sys.argv[1])
def logs(f):
    return {s.split(' ',1)[0]:s.split(' ',1)[1] for s in f.read_text().splitlines() if ' ' in s}
def acceptance(l):
    assert 'BOARD_TEAM_LAYOUT_MOUNT_PASS' in l
    return json.loads(l['BOARD_TEAM_LAYOUT_MOUNT_PASS'])
def exact_rpc(a,b):
    return a['rpcCounts']==b['rpcCounts'] and a['coreArgs']==b['coreArgs']
def semantic(s):
    return {k:s[k] for k in ('tables','groups','menus')}
reports=[]; fail=0
for n in (138,31):
    for w in (1440,390):
        check={}
        for arm in ('baseline','candidate'):
            functional=logs(root/'functional'/f'{n}-{w}-{arm}-noop.log')
            preflight=logs(root/'functional'/f'{n}-{w}-{arm}-rail.log')
            for marker in ('COUNT_SELECTION_ACCEPTANCE','TRUSTED_RAIL_ACCEPTANCE','BOARD_TEAM_LAYOUT_MOUNT_PASS'):assert marker in preflight
            assert 'NOOP_EQUIVALENCE_PASS' in functional and 'NOOP_NATIVE_FALLBACK_PASS' in functional
            equivalence=json.loads(functional['NOOP_EQUIVALENCE_PASS']);assert equivalence['candidateArm']==(arm=='candidate')
            timing=logs(root/'screen'/f'{n}-{w}-{arm}.log');assert 'TIMING_COUNT_ACCEPTANCE' in timing
            d=json.loads(timing['ACTUAL_BOARD_NOOP_SCREEN']);assert d['mode']==arm and len(d['samples'])==17
            c=json.loads(timing['CAUSAL_RESULT_TIMELINE'])
            check[arm]={'functional':acceptance(functional),'preflight':acceptance(preflight),'equivalence':equivalence,'fallback':json.loads(functional['NOOP_NATIVE_FALLBACK_PASS']),'timing':d,'acceptance':acceptance(timing),'causal':c}
        a,b=check['baseline'],check['candidate']
        parities={mode:exact_rpc(a[mode],b[mode]) for mode in ('functional','preflight','acceptance')}
        parities['nativeSemanticSnapshot']=all(semantic(a['equivalence'][step])==semantic(b['equivalence'][step]) for step in ('initial','first','second'))
        parities['changedFallback']=a['fallback']==b['fallback']
        metrics={}
        for metric in ('entryMs','resultLatency','clearLatency','verticalScroll'):
            av=a['timing'][metric];bv=b['timing'][metric]
            if metric=='verticalScroll':av=statistics.median(av);bv=statistics.median(bv)
            metrics[metric]={'baseline':av,'candidate':bv,'pass':bv<=av}
        av=a['acceptance']['navigationMs'];bv=b['acceptance']['navigationMs'];metrics['navigationMs']={'baseline':av,'candidate':bv,'pass':bv<=av}
        for metric in ('keyToCommit','keyToTwoFrames'):
            av=a['causal'][metric];bv=b['causal'][metric];metrics[metric]={'baseline':av,'candidate':bv,'pass':bv<=av}
        av=a['timing']['eventToTwoFramesP95'];bv=b['timing']['eventToTwoFramesP95']
        metrics['trustedInputP95']={'baseline':av,'candidate':bv,'pass':bv<100}
        fail+=sum(not v for v in parities.values())+sum(not v['pass'] for v in metrics.values())
        reports.append({'total':n,'width':w,'metrics':metrics,'parities':parities,'mounts':{arm:check[arm]['timing']['mounts'] for arm in check},'sameShapeIdentity':{arm:check[arm]['equivalence']['firstIdentity'] for arm in check}})
retry={}
for arm in ('baseline','candidate'):
    l=logs(root/'functional'/f'{arm}-invalid-first.log')
    assert 'FAILED_RECEIPT_LEGACY_RETRY_PASS' in l
    retry[arm]=acceptance(l)
retryParity=exact_rpc(retry['baseline'],retry['candidate']);fail+=not retryParity
out={'screenOnly':True,'pairedTrials':8,'failedScreenGates':fail,'invalidFirstRpcParity':retryParity,'results':reports,'releaseGatesPending':'Original same-job 20/20 A/A, 48 B/C, eight supplemental true-result repeatability gates, actual signed acceptance, CI and all 11 hosted checks/exact assets. No promotion from this screen.'}
(root/'screen-summary.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out,indent=2));sys.exit(1 if fail else 0)
