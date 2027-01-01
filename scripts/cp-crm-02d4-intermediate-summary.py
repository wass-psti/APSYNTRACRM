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
    return (p['groups'],p['ungrouped'],p['noResults'],p['collapse'])
for tf in sorted(root.glob('*.trace.json')):
    tl=json.loads(pathlib.Path(str(tf)+'.timeline.json').read_text())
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
        interval={'id':start['id'],'query':schedule['query'],'start':ts(start),'end':ts(end),'timerMs':(ts(start)-ts(schedule))/1000,
                  'durationMs':(ts(end)-ts(start))/1000,'restored':restored,'render':associated}
        callback_intervals.append(interval)
    final=next(e for e in reversed(of('projection')) if e['query']=='Synthetic item 13')
    expected=[f'12345678-0000-4000-8000-{100+i:012d}' for i in range(138 if '138-' in tf.name else 31) if 'Synthetic item 13' in f'Synthetic item {i}']
    assert [item for g in final['groups'] for item in g[1]]+final['ungrouped']==expected
    buckets=[]
    for k in keys:
        b=origin+k['eventStamp']*1000;e=ts(k)
        assert e>=b-1000
        callbacks=[cb for cb in callback_intervals if cb['end']>b and cb['start']<e]
        # Direct callback overlap; no causal claim beyond same-thread temporality.
        def same(cb):return cb['render'] is not None and cb['render']['exactLogicalShapeUnchanged'] is True
        unchanged=[(max(b,x['start']),min(e,x['end'])) for x in callbacks if same(x)]
        changed=[(max(b,x['start']),min(e,x['end'])) for x in callbacks if not same(x)]
        # Main-thread RunTasks containing an unchanged render, including adjacent style/paint within that task.
        linked=[t for t in main if t['name']=='RunTask' and any(t['ts']<=x['start']<t['ts']+t['dur'] for x in callback_intervals if same(x))]
        functions=[]
        for fn in main:
            if fn['name']!='FunctionCall' or fn['ts']>=e or fn['ts']+fn['dur']<=b:continue
            d=fn.get('args',{}).get('data',{})
            functions.append({'function':d.get('functionName'),'url':str(d.get('url','')).split('?')[0],'line':d.get('lineNumber'),'ms':(min(e,fn['ts']+fn['dur'])-max(b,fn['ts']))/1000})
        types={name:duration(spans(main,b,e,{name})) for name in ('RunTask','EventDispatch','FunctionCall','UpdateLayoutTree','Layout','Paint','ParseHTML','TimerFire')}
        buckets.append({'key':k['key'],'queueMs':max(0,(e-b)/1000),'directUnchangedCallbackMs':duration(unchanged),'directOtherCallbackMs':duration(changed),'linkedUnchangedRenderRunTaskMs':duration(spans(linked,b,e)),'overlapByCategoryMs':types,'topFunctions':sorted(functions,key=lambda x:x['ms'],reverse=True)[:5]})
    report.append({'fixture':tf.name,'initialLogicalRows':sum(len(g[1]) for g in tl['initial']['groups']),'nativeScheduled':len(sched),'nativeFired':len(fired),'nativeCancelled':len(cancelled),'renders':renders,'callbacks':callback_intervals,'keys':buckets,
                   'unchangedFullRenderInvocations':sum(r['exactLogicalShapeUnchanged'] is True and r['sameInput'] is False for r in renders),
                   'unchangedDirectCallbackOverlapMs':sum(k['directUnchangedCallbackMs'] for k in buckets),
                   'unchangedLinkedRunTaskOverlapMs':sum(k['linkedUnchangedRenderRunTaskMs'] for k in buckets)})
assert len(report)==4
(root/'intermediate-attribution.json').write_text(json.dumps({'fixtures':report,'warning':'Trace-only timings; overlapping categories are not additive. Direct temporal overlap is not exclusive causation.'},indent=2)+'\n')
for r in report:
 print(r['fixture'],'schedules',r['nativeScheduled'],'fired',r['nativeFired'],'cancelled',r['nativeCancelled'],'unchanged remounts',r['unchangedFullRenderInvocations'],'direct overlap',round(r['unchangedDirectCallbackOverlapMs'],1),'linked task overlap',round(r['unchangedLinkedRunTaskOverlapMs'],1))
