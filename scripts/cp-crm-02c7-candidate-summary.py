"""Candidate comparison: only executed after a passing in-job A/A sentinel."""
import json
import math
from pathlib import Path
import statistics
import sys

root=Path(sys.argv[1]); trials={}
# Separate fresh-context acceptance remains mandatory in both arms.
for total in (138,31):
    for width in (1440,390):
        for repeat in (1,2):
            baseline=root.parent/'board-preflight'/f'rail-{total}-{width}-{repeat}.log'
            candidate=root/f'preflight-{total}-{width}-{repeat}.log'
            for f in (baseline,candidate):
                lines=f.read_text().splitlines()
                for marker in ('COUNT_SELECTION_ACCEPTANCE','TRUSTED_RAIL_ACCEPTANCE','BOARD_TEAM_LAYOUT_MOUNT_PASS'):
                    assert any(l.startswith(marker+' ') for l in lines),f

for f in root.glob('02c7-bc-*.log'):
    lines=f.read_text().splitlines()
    assert any(l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS') for l in lines),f
    assert any(l.startswith('TIMING_COUNT_ACCEPTANCE') for l in lines),f
    d=next(json.loads(l.split(' ',1)[1]) for l in lines if l.startswith('ACTUAL_BOARD_NOOP_SCREEN'))
    assert d['mode']==d['run'].split('-')[1] and len(d['samples'])==17,f
    acceptance=next(json.loads(l.split(' ',1)[1]) for l in lines if l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS'))
    for key in ('rpcCounts','coreArgs','navigationMs'): d[key]=acceptance[key]
    assert not any(l.startswith('TRUSTED_RAIL_ACCEPTANCE') for l in lines),f
    trials[d['total'],d['width'],d['run']]=d
assert len(trials)==48,len(trials)
assert len({x['revision'] for x in trials.values()})==1
report=[]
for total in (138,31):
    for width in (1440,390):
        result={'total':total,'width':width,'metrics':{}}
        for metric in ('entryMs','resultLatency','clearLatency','verticalScroll','navigationMs'):
            vals={}
            for arm in ('baseline','candidate'):
                v=[trials[total,width,f'{p}-{arm}'][metric] for p in range(1,7)]
                vals[arm]=[statistics.median(x) for x in v] if metric=='verticalScroll' else v
            medians={arm:statistics.median(vals[arm]) for arm in vals}
            result['metrics'][metric]={'trials':vals,'medians':medians,'pass':medians['candidate']<=medians['baseline']}
        p95={}; burst={}
        for arm in ('baseline','candidate'):
            values=sorted(x['inputToPaint'] for p in range(1,7) for x in trials[total,width,f'{p}-{arm}']['samples'])
            p95[arm]=values[math.ceil(.95*len(values))-1]
            burst[arm]=[trials[total,width,f'{p}-{arm}']['eventToTwoFramesP95'] for p in range(1,7)]
        result['metrics']['trustedInputP95']={'aggregate':p95,'burst':burst,'pass':p95['candidate']<100 and max(burst['candidate'])<100}
        result['rpcCountsExact']=all(trials[total,width,f'{p}-baseline']['rpcCounts']==trials[total,width,f'{p}-candidate']['rpcCounts'] and trials[total,width,f'{p}-baseline']['coreArgs']==trials[total,width,f'{p}-candidate']['coreArgs'] for p in range(1,7))
        report.append(result)
failed=sum(not m['pass'] for r in report for m in r['metrics'].values())
request_failures=sum(not r['rpcCountsExact'] for r in report)
summary={'requestParityFailures':request_failures,'revision':next(iter(trials.values()))['revision'],'trials':len(trials),'failedCandidateGates':failed,'passedCandidateGates':24-failed,'results':report}
(root/'summary.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary,indent=2));sys.exit(1 if failed or request_failures else 0)
