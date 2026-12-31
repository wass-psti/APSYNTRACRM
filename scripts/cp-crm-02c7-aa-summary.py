"""Identical-source A/A variability gate. No candidate or production assertions."""
import json
import math
from pathlib import Path
import statistics
import sys

root = Path(sys.argv[1])
trials = {}
for f in root.glob('02c6-aa-*.log'):
    lines = f.read_text().splitlines()
    assert any(l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS') for l in lines), f
    d = next(json.loads(l.split(' ', 1)[1]) for l in lines if l.startswith('ACTUAL_BOARD_NOOP_SCREEN'))
    assert d['mode'] == 'baseline' and len(d['samples']) == 17, f
    trials[(d['total'], d['width'], d['run'])] = d
assert len(trials) == 24, len(trials)
assert len({d['revision'] for d in trials.values()}) == 1
report = []
for total in (138, 31):
    for width in (1440, 390):
        result = {'total': total, 'width': width, 'metrics': {}}
        for metric in ('entryMs', 'eventToTwoFramesP95', 'resultLatency', 'clearLatency', 'verticalScroll'):
            values = {}
            for arm in 'AB':
                samples = [trials[total, width, f'{p}-{arm}'][metric] for p in (1, 2, 3)]
                values[arm] = [statistics.median(x) for x in samples] if metric == 'verticalScroll' else samples
            medians = {arm: statistics.median(values[arm]) for arm in 'AB'}
            delta = abs(medians['A'] - medians['B'])
            threshold = max(medians['A'] * .2, 50) if metric == 'eventToTwoFramesP95' else medians['A'] * .15
            result['metrics'][metric] = {'trials': values, 'medians': medians, 'differenceMs': delta, 'thresholdMs': threshold, 'pass': delta <= threshold}
        for arm in 'AB':
            samples = sorted(x['inputToPaint'] for p in (1, 2, 3) for x in trials[total, width, f'{p}-{arm}']['samples'])
            result[f'aggregateTrustedP95{arm}'] = samples[math.ceil(.95 * len(samples)) - 1]
        report.append(result)
failed = sum(not m['pass'] for r in report for m in r['metrics'].values())
summary = {'revision': next(iter(trials.values()))['revision'], 'trials': len(trials), 'failedStabilityGates': failed, 'passedStabilityGates': 20 - failed, 'results': report}
(root / 'summary.json').write_text(json.dumps(summary, indent=2) + '\n')
print(json.dumps(summary, indent=2))
sys.exit(1 if failed else 0)
