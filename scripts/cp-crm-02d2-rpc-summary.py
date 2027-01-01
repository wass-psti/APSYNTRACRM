"""Independent strict RPC parity and idle/scheduling report; no exclusions."""
import json, pathlib, sys, statistics
root=pathlib.Path(sys.argv[1]); runs={}; pass_rpc=True
for f in sorted(root.glob('02c6-aa-*.log')):
    items={ln.split(' ',1)[0]:ln.split(' ',1)[1] for ln in f.read_text().splitlines() if ' ' in ln}
    d=json.loads(items['ACTUAL_BOARD_NOOP_SCREEN'])
    end=json.loads(items['BOARD_TEAM_LAYOUT_MOUNT_PASS'])
    timeline=json.loads(items['ALL_RPC_TIMELINE'])
    diag=json.loads(items['CONTEXT_DIAGNOSTICS'])
    host=[]
    for moment in ('before','after'):
        line=next(x for x in pathlib.Path(str(f)+'.host-'+moment).read_text().splitlines() if x.startswith('cpu '))
        host.append([int(j) for j in line.split()[1:9]])
    delta=[b-a for a,b in zip(*host)]
    r={'total':d['total'],'width':d['width'],'run':d['run'],'hostStealPercent':100*delta[7]/sum(delta),'maxDispatchDelayMs':max(x['delayMs'] for x in d['dispatchCadence']),
       'entryMs':d['entryMs'],'eventToTwoFramesP95':d['eventToTwoFramesP95'],'resultLatency':d['resultLatency'],'clearLatency':d['clearLatency'],'verticalScroll':statistics.median(d['verticalScroll']),'navigationMs':end['navigationMs'],
       'rpcCounts':end['rpcCounts'],'coreArgs':end['coreArgs'],'authTimeline':[x for x in timeline if x['rpc']=='wm_auth_access_context'],'contextDiagnostics':diag}
    runs[(r['total'],r['width'],r['run'])]=r
assert len(runs)==24
reports=[]
for n in (138,31):
    for w in (1440,390):
        group=[r for (nn,ww,_),r in runs.items() if (nn,ww)==(n,w)]
        assert len(group)==6
        same=all(r['rpcCounts']==group[0]['rpcCounts'] and r['coreArgs']==group[0]['coreArgs'] for r in group)
        pass_rpc=pass_rpc and same
        reports.append({'total':n,'width':w,'exactRpcParity':same,'trials':group})
        print(n,w,'exact RPC parity',same)
(root/'rpc-host-summary.json').write_text(json.dumps({'pass':pass_rpc,'groups':reports},indent=2)+'\n')
sys.exit(0 if pass_rpc else 1)
