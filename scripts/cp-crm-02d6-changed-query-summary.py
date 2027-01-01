"""Intermediate query causal trace: exact projection and main-thread overlap, not a speed gate."""
import json, pathlib, sys, statistics
root=pathlib.Path(sys.argv[1]); report=[]
def spans(events, begin, end, names=None):
    ints=[]
    for e in events:
        if names is not None and e['name'] not in names: continue
        a=max(begin,e['ts']);b=min(end,e['ts']+e.get('dur',0))
        if b>a:ints.append((a,b))
    return ints
def duration(intervals):
    merged=[]
    for a,b in sorted(intervals):
        if merged and a<=merged[-1][1]: merged[-1]=(merged[-1][0],max(merged[-1][1],b))
        else:merged.append((a,b))
    return sum(b-a for a,b in merged)/1000
def shape(p):
    assert p is not None and not p['grouped'] and not p['filtered'],p
    assert [g[0] for g in p['groups']]==[g[0] for g in p['collapse']],p
    assert [len(g[1]) for g in p['groups']]==[g[2] for g in p['collapse']],p
    return [[[g[0],c[1],g[1]] for g,c in zip(p['groups'],p['collapse'])],p['ungrouped'],p['noResults']]
for tf in sorted(root.glob('*.trace.json')):
    tl=json.loads(pathlib.Path(str(tf)+'.timeline.json').read_text())
    arm='candidate' if '-candidate.' in tf.name else 'baseline'
    log=root/(tf.name.replace('.trace.json','.log'))
    ls=log.read_text().splitlines()
    assert any(l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS ') for l in ls)
    causal=next(json.loads(l.split(' ',1)[1]) for l in ls if l.startswith('CAUSAL_RESULT_TIMELINE '))
    acceptance=next(json.loads(l.split(' ',1)[1]) for l in ls if l.startswith('BOARD_TEAM_LAYOUT_MOUNT_PASS '))
    raw=json.loads(tf.read_text()); trace=raw.get('traceEvents',raw) if isinstance(raw,dict) else raw
    assert len(tl['events']) and tl['initial'] and tl['pending'] is None and tl['current'] is None
    ev=tl['events']; marks={e['name']:e for e in trace if e['name'].startswith('aps-02d4-') and e.get('ph')=='I'}
    begin=next(e for e in ev if e['kind']=='burst-start')
    anchor=marks[begin['mark']]; origin=anchor['ts']-anchor['args']['data']['startTime']*1000
    assert all(e['mark'] in marks for e in ev)
    def ts(e): return marks[e['mark']]['ts']
    main=[e for e in trace if e.get('pid')==anchor['pid'] and e.get('tid')==anchor['tid'] and e.get('ph')=='X' and e.get('dur',0)>0]
    def of(kind):return [e for e in ev if e['kind']==kind]
    keys=of('key'); inputs=of('input'); sched=of('schedule'); fired=of('fire'); cancelled=of('cancel'); ended=of('callback-end')
    assert len(keys)==len(inputs)==17 and ''.join(e['key'] for e in keys)=='Synthetic item 13'
    assert len(sched)==len(inputs) and [e['query'] for e in sched]==[e['query'] for e in inputs]
    assert {e['id'] for e in sched}=={e['id'] for e in fired}|{e['id'] for e in cancelled}
    assert {e['id'] for e in fired}=={e['id'] for e in ended} and not ({e['id'] for e in fired}&{e['id'] for e in cancelled})
    last=shape(tl['initial']); renders=[]; by_cb={}; callback_intervals=[]
    for start in of('render-start'):
        end=next(e for e in of('render-end') if e['id']==start['id'])
        projections=[e for e in of('projection') if e['render']==start['id']]
        assert len(projections)<=1
        p=projections[0] if projections else None
        equal=shape(p)==last if p else None
        if p:last=shape(p)
        phase=lambda kind:next((e for e in of(kind) if e['render']==start['id']),None)
        proj_start=phase('projection-start'); index_start=phase('index-start');index_end=phase('index-end')
        if p:assert proj_start and index_start and index_end
        item={'projectionConstructionMs':(ts(p)-ts(proj_start))/1000 if p else None,'searchIndexMs':(ts(index_end)-ts(index_start))/1000 if p else None,'renderMainThreadByCategoryMs':{name:duration(spans(main,ts(start),ts(end),{name})) for name in ('FunctionCall','UpdateLayoutTree','Layout','Paint','ParseHTML')},'id':start['id'],'callback':start['callback'],'query':start['query'],'exactLogicalShapeUnchanged':equal,
              'sameShell':end['sameShell'],'sameContent':end['sameContent'],'sameInput':end['sameInput'],'oldInputConnected':end['oldInputConnected'],
              'logicalRows':sum(len(g[1]) for g in p['groups'])+len(p['ungrouped']) if p else None,'ms':(ts(end)-ts(start))/1000}
        renders.append(item)
        if item['callback'] is not None:
            assert item['callback'] not in by_cb
            by_cb[item['callback']]=item
    for start in fired:
        end=next(e for e in ended if e['id']==start['id'])
        schedule=next(e for e in sched if e['id']==start['id'])
        associated=by_cb.get(start['id'])
        restored=any(e['id']==start['id'] for e in of('restore'))
        noop=next((e for e in of('noop') if e['id']==start['id']),None)
        eq=next((e for e in of('equal-shape-check') if e['id']==start['id']),None)
        if noop:
            assert arm=='candidate' and eq and associated is None and not restored and noop['sameInput'] and noop['oldInputConnected']
            preceding=[p for p in of('projection') if ts(p)<ts(noop)]
            expected_shape=shape(preceding[-1] if preceding else tl['initial'])
            assert json.loads(eq['shape'])==expected_shape, (schedule['query'],'exact no-op shape mismatch')
        cause='noop' if noop else 'changed-render' if associated and associated['exactLogicalShapeUnchanged'] is False else 'unchanged-render' if associated and associated['exactLogicalShapeUnchanged'] is True else 'other'
        interval={'id':start['id'],'query':schedule['query'],'start':ts(start),'end':ts(end),'timerMs':(ts(start)-ts(schedule))/1000,
                  'durationMs':(ts(end)-ts(start))/1000,'restored':restored,'render':associated,'cause':cause,'actualNoopShape':json.loads(eq['shape']) if noop else None}
        callback_intervals.append(interval)
    final=next(e for e in reversed(of('projection')) if e['query']=='Synthetic item 13')
    expected=[f'12345678-0000-4000-8000-{100+i:012d}' for i in range(138) if 'Synthetic item 13' in f'Synthetic item {i}']
    assert [item for g in final['groups'] for item in g[1]]+final['ungrouped']==expected
    buckets=[]
    for k in keys:
        b=origin+k['eventStamp']*1000;e=ts(k)
        assert e>=b-1000
        callbacks=[cb for cb in callback_intervals if cb['end']>b and cb['start']<e]
        # Direct callback overlap; no causal claim beyond same-thread temporality.
        def same(cb):return cb['render'] is not None and cb['render']['exactLogicalShapeUnchanged'] is True
        unchanged=[(max(b,x['start']),min(e,x['end'])) for x in callbacks if same(x)]
        changed=[(max(b,x['start']),min(e,x['end'])) for x in callbacks if x['cause']=='changed-render']
        other=[(max(b,x['start']),min(e,x['end'])) for x in callbacks if x['cause'] not in ('changed-render','unchanged-render')]
        owners=[{'id':x['id'],'query':x['query'],'cause':x['cause'],'directOverlapMs':(min(e,x['end'])-max(b,x['start']))/1000} for x in callbacks]
        # Main-thread RunTasks containing an unchanged render, including adjacent style/paint within that task.
        linked=[t for t in main if t['name']=='RunTask' and any(t['ts']<=x['start']<t['ts']+t['dur'] for x in callback_intervals if same(x))]
        linked_changed=[t for t in main if t['name']=='RunTask' and any(t['ts']<=x['start']<t['ts']+t['dur'] for x in callback_intervals if x['cause']=='changed-render')]
        functions=[]
        for fn in main:
            if fn['name']!='FunctionCall' or fn['ts']>=e or fn['ts']+fn['dur']<=b:continue
            d=fn.get('args',{}).get('data',{})
            functions.append({'function':d.get('functionName'),'url':str(d.get('url','')).split('?')[0],'line':d.get('lineNumber'),'ms':(min(e,fn['ts']+fn['dur'])-max(b,fn['ts']))/1000})
        types={name:duration(spans(main,b,e,{name})) for name in ('RunTask','EventDispatch','FunctionCall','UpdateLayoutTree','Layout','Paint','ParseHTML','TimerFire')}
        buckets.append({'key':k['key'],'queueMs':max(0,(e-b)/1000),'directUnchangedCallbackMs':duration(unchanged),'directChangedCallbackMs':duration(changed),'directOtherCallbackMs':duration(other),'linkedChangedRenderRunTaskMs':duration(spans(linked_changed,b,e)),'callbackOwners':owners,'linkedUnchangedRenderRunTaskMs':duration(spans(linked,b,e)),'overlapByCategoryMs':types,'topFunctions':sorted(functions,key=lambda x:x['ms'],reverse=True)[:5]})
    assert abs(keys[-1]['eventStamp']-causal['causal']['keyStamp'])<=1
    if arm=='candidate':assert any(cb['cause']=='noop' for cb in callback_intervals),'candidate did not take measured no-op path'
    report.append({'fixture':tf.name,'arm':arm,'rpcCounts':acceptance['rpcCounts'],'coreArgs':acceptance['coreArgs'],'finalKeyQueue':buckets[-1],'finalCausal':causal,'noops':sum(cb['cause']=='noop' for cb in callback_intervals),'initialLogicalRows':sum(len(g[1]) for g in tl['initial']['groups']),'nativeScheduled':len(sched),'nativeFired':len(fired),'nativeCancelled':len(cancelled),'renders':renders,'callbacks':callback_intervals,'keys':buckets,
                   'unchangedFullRenderInvocations':sum(r['exactLogicalShapeUnchanged'] is True and r['sameInput'] is False for r in renders),
                   'unchangedDirectCallbackOverlapMs':sum(k['directUnchangedCallbackMs'] for k in buckets),
                   'unchangedLinkedRunTaskOverlapMs':sum(k['linkedUnchangedRenderRunTaskMs'] for k in buckets)})
assert len(report)==4
timing_parity={}
for width in (1440,390):
    g=[r for r in report if f'138-{width}-' in r['fixture']];assert len(g)==2
    timing_parity[str(width)]=g[0]['rpcCounts']==g[1]['rpcCounts'] and g[0]['coreArgs']==g[1]['coreArgs']
(root/'intermediate-attribution.json').write_text(json.dumps({'exactTimingRpcParity':timing_parity,'fixtures':report,'warning':'Trace-only timings; overlapping categories are not additive. Direct temporal overlap is not exclusive causation.'},indent=2)+'\n')
for r in report:
 print(r['fixture'],'schedules',r['nativeScheduled'],'fired',r['nativeFired'],'cancelled',r['nativeCancelled'],'noops',r['noops'],'final key',json.dumps({'queue':r['finalKeyQueue'],'causal':r['finalCausal']}))

# Independent synthetic 31-phone auth-origin lane: no sensitive identity/token logging.
auth={}
for arm in ('baseline','candidate'):
    log=root.parent/'auth'/f'31-390-{arm}.log'
    lines=log.read_text().splitlines()
    def get(prefix):return next(json.loads(l.split(' ',1)[1]) for l in lines if l.startswith(prefix+' '))
    acceptance=get('BOARD_TEAM_LAYOUT_MOUNT_PASS')
    timeline=get('AUTH_RPC_PROVENANCE_TIMELINE');origins=get('AUTH_RPC_ORIGINS')
    read_requests=[r for r in timeline if r['rpc']=='wm_auth_access_context']
    coverage=len(origins)==len(read_requests)
    auth[arm]={'rpcCounts':acceptance['rpcCounts'],'coreArgs':acceptance['coreArgs'],'authRequests':read_requests,'originStacks':origins,'exactOriginCoverage':coverage}
same=auth['baseline']['rpcCounts']==auth['candidate']['rpcCounts'] and auth['baseline']['coreArgs']==auth['candidate']['coreArgs']
(root/'auth-origin-attribution.json').write_text(json.dumps({'exactRpcParity':same,'arms':auth},indent=2)+'\n')
print('AUTH_ORIGIN_PARITY',same)
# A discrepancy is not waived simply because the trace is diagnostic.
def parsed(path,prefix):
    return next(json.loads(l.split(' ',1)[1]) for l in path.read_text().splitlines() if l.startswith(prefix+' '))
def rpc_eq(a,b):return a['rpcCounts']==b['rpcCounts'] and a['coreArgs']==b['coreArgs']
def semantics(x):return {k:x[k] for k in ('tables','groups','menus')}
parities={}
for width in (1440,390):
    for lane in ('rail','noop'):
        a=root.parent/'functional'/f'138-{width}-baseline-{lane}.log'
        b=root.parent/'functional'/f'138-{width}-candidate-{lane}.log'
        parities[f'{width}-{lane}-rpc']=rpc_eq(parsed(a,'BOARD_TEAM_LAYOUT_MOUNT_PASS'),parsed(b,'BOARD_TEAM_LAYOUT_MOUNT_PASS'))
        if lane=='noop':
            x,y=parsed(a,'NOOP_EQUIVALENCE_PASS'),parsed(b,'NOOP_EQUIVALENCE_PASS')
            parities[f'{width}-native-semantics']=all(semantics(x[step])==semantics(y[step]) for step in ('initial','first','second'))
            parities[f'{width}-changed-fallback']=parsed(a,'NOOP_NATIVE_FALLBACK_PASS')==parsed(b,'NOOP_NATIVE_FALLBACK_PASS')
a=root.parent/'functional'/'baseline-invalid-first.log';b=root.parent/'functional'/'candidate-invalid-first.log'
parities['invalid-first-rpc']=rpc_eq(parsed(a,'BOARD_TEAM_LAYOUT_MOUNT_PASS'),parsed(b,'BOARD_TEAM_LAYOUT_MOUNT_PASS'))
a=root.parent/'auth'/'31-390-baseline.log';b=root.parent/'auth'/'31-390-candidate.log'
x,y=parsed(a,'NOOP_EQUIVALENCE_PASS'),parsed(b,'NOOP_EQUIVALENCE_PASS')
parities['31-mobile-native-semantics']=all(semantics(x[step])==semantics(y[step]) for step in ('initial','first','second'))
(root/'functional-parity.json').write_text(json.dumps(parities,indent=2)+'\n')
print('TRACE_TIMING_RPC_PARITY',timing_parity)
print('FUNCTIONAL_PARITY',parities)
sys.exit(0 if same and all(v['exactOriginCoverage'] for v in auth.values()) and all(timing_parity.values()) and all(parities.values()) else 1)
