"""Independent screening result: every failed/missing lane stays failed; no release acceptance."""
import json,pathlib,statistics,sys
root=pathlib.Path(sys.argv[1]); failures=[]; reports=[];statuses={}
for lane in ('functional','screen'):
    f=root/lane/'status.tsv'
    if not f.exists():failures.append({'lane':lane,'reason':'missing status manifest'});continue
    for line in f.read_text().splitlines():
        key,status=line.rsplit('\t',1);statuses[key]=int(status)
        if int(status):failures.append({'lane':key,'reason':f'failed status {status}'})
def read(relative, markers):
    f=root/relative
    key='artifacts/'+relative
    if key not in statuses:failures.append({'lane':key,'reason':'missing execution status'})
    if not f.exists():failures.append({'lane':key,'reason':'missing log'});return None
    lines=f.read_text().splitlines()
    out={s.split(' ',1)[0]:s.split(' ',1)[1] for s in lines if ' ' in s}
    absent=[m for m in markers if m not in out]
    if absent:failures.append({'lane':key,'reason':'missing assertions','markers':absent});return None
    try:return {m:json.loads(out[m]) for m in markers}
    except ValueError as e:failures.append({'lane':key,'reason':'invalid JSON','detail':str(e)});return None
def exact_rpc(a,b):
    return a['rpcCounts']==b['rpcCounts'] and a['coreArgs']==b['coreArgs']
def semantic(s):
    return {k:s[k] for k in ('tables','groups','menus')}
max_rails={}
for arm in ('baseline','candidate'):
    max_rails[arm]=read(f'functional/{arm}-max-rail.log',('BOARD_MOBILE_SEARCH_SELECTION_PASS','NATIVE_RAIL_REVERSE_DIAGNOSTIC_PASS'))
    # Original autosave script's exit status is its existing acceptance contract.
    f=f'functional/{arm}-autosave.log'
    if 'artifacts/'+f not in statuses or not (root/f).exists():failures.append({'lane':f,'reason':'missing autosave execution'})
for n in (138,31):
    for w in (1440,390):
        check={}
        for arm in ('baseline','candidate'):
            fn=read(f'functional/{n}-{w}-{arm}-noop.log',('BOARD_TEAM_LAYOUT_MOUNT_PASS','NOOP_EQUIVALENCE_PASS','NOOP_NATIVE_FALLBACK_PASS'))
            native=read(f'functional/{n}-{w}-{arm}-rail.log',('COUNT_SELECTION_ACCEPTANCE','TRUSTED_RAIL_ACCEPTANCE','BOARD_TEAM_LAYOUT_MOUNT_PASS'))
            timing=read(f'screen/{n}-{w}-{arm}.log',('ACTUAL_BOARD_NOOP_SCREEN','CAUSAL_RESULT_TIMELINE','TIMING_COUNT_ACCEPTANCE','BOARD_TEAM_LAYOUT_MOUNT_PASS'))
            if fn and fn['NOOP_EQUIVALENCE_PASS']['candidateArm']!=(arm=='candidate'):
                failures.append({'lane':f'{n}-{w}-{arm}-noop','reason':'wrong arm'})
                fn=None
            if timing and (timing['ACTUAL_BOARD_NOOP_SCREEN']['mode']!=arm or len(timing['ACTUAL_BOARD_NOOP_SCREEN']['samples'])!=17):
                failures.append({'lane':f'{n}-{w}-{arm}-screen','reason':'wrong arm or incomplete samples'})
                timing=None
            check[arm]={'functional':fn,'native':native,'timing':timing}
        a,b=check['baseline'],check['candidate'];parities={};metrics={};mounts={};identities={}
        if a['functional'] and b['functional']:
            fa,fb=a['functional'],b['functional']
            parities['functional']=exact_rpc(fa['BOARD_TEAM_LAYOUT_MOUNT_PASS'],fb['BOARD_TEAM_LAYOUT_MOUNT_PASS'])
            ea,eb=fa['NOOP_EQUIVALENCE_PASS'],fb['NOOP_EQUIVALENCE_PASS']
            parities['nativeSemanticSnapshot']=all(semantic(ea[step])==semantic(eb[step]) for step in ('initial','first','second'))
            parities['changedFallback']=fa['NOOP_NATIVE_FALLBACK_PASS']==fb['NOOP_NATIVE_FALLBACK_PASS']
            identities={'baseline':ea['firstIdentity'],'candidate':eb['firstIdentity']}
        else:
            parities.update(functional=None,nativeSemanticSnapshot=None,changedFallback=None)
        if a['native'] and b['native']:
            parities['preflight']=exact_rpc(a['native']['BOARD_TEAM_LAYOUT_MOUNT_PASS'],b['native']['BOARD_TEAM_LAYOUT_MOUNT_PASS'])
        else:parities['preflight']=None
        if a['timing'] and b['timing']:
            ta,tb=a['timing'],b['timing'];da,db=ta['ACTUAL_BOARD_NOOP_SCREEN'],tb['ACTUAL_BOARD_NOOP_SCREEN'];ca,cb=ta['CAUSAL_RESULT_TIMELINE'],tb['CAUSAL_RESULT_TIMELINE'];aa,ab=ta['BOARD_TEAM_LAYOUT_MOUNT_PASS'],tb['BOARD_TEAM_LAYOUT_MOUNT_PASS']
            parities['acceptance']=exact_rpc(aa,ab)
            for metric in ('entryMs','resultLatency','clearLatency','verticalScroll'):
                av,bv=da[metric],db[metric]
                if metric=='verticalScroll':av,bv=statistics.median(av),statistics.median(bv)
                metrics[metric]={'baseline':av,'candidate':bv,'pass':bv<=av}
            av,bv=aa['navigationMs'],ab['navigationMs'];metrics['navigationMs']={'baseline':av,'candidate':bv,'pass':bv<=av}
            for metric in ('keyToCommit','keyToTwoFrames'):
                av,bv=ca[metric],cb[metric];metrics[metric]={'baseline':av,'candidate':bv,'pass':bv<=av}
            av,bv=da['eventToTwoFramesP95'],db['eventToTwoFramesP95'];metrics['trustedInputP95']={'baseline':av,'candidate':bv,'pass':bv<100}
            mounts={'baseline':da['mounts'],'candidate':db['mounts']}
        else:
            parities['acceptance']=None
            for metric in ('entryMs','resultLatency','clearLatency','verticalScroll','navigationMs','keyToCommit','keyToTwoFrames','trustedInputP95'):
                metrics[metric]={'baseline':None,'candidate':None,'pass':False,'reason':'incomplete pair'}
        for k,v in parities.items():
            if v is not True:failures.append({'lane':f'{n}-{w}','reason':'parity failed/unverified','gate':k})
        for k,v in metrics.items():
            if not v['pass']:failures.append({'lane':f'{n}-{w}','reason':'screen metric failed/unverified','gate':k})
        reports.append({'total':n,'width':w,'metrics':metrics,'parities':parities,'mounts':mounts,'sameShapeIdentity':identities})
retry={}
for arm in ('baseline','candidate'):
    retry[arm]=read(f'functional/{arm}-invalid-first.log',('BOARD_TEAM_LAYOUT_MOUNT_PASS',))
    # Retry marker intentionally has no JSON payload.
    f=root/'functional'/f'{arm}-invalid-first.log'
    if not f.exists() or not any(l.startswith('FAILED_RECEIPT_LEGACY_RETRY_PASS') for l in f.read_text().splitlines()):
        failures.append({'lane':f'{arm}-invalid-first','reason':'missing explicit failed receipt fallback assertion'})
retryParity=bool(retry['baseline'] and retry['candidate'] and exact_rpc(retry['baseline']['BOARD_TEAM_LAYOUT_MOUNT_PASS'],retry['candidate']['BOARD_TEAM_LAYOUT_MOUNT_PASS']))
if not retryParity:failures.append({'lane':'invalid-first','reason':'RPC parity failed/unverified'})
out={'screenOnly':True,'completedTimingPairs':sum(bool(r['mounts']) for r in reports),'failedScreenGates':len(failures),'failures':failures,'laneStatuses':statuses,'invalidFirstRpcParity':retryParity,
     'nativeMaxRailAcceptance':{arm:bool(v) and statuses.get('artifacts/functional/'+arm+'-max-rail.log')==0 for arm,v in max_rails.items()},'results':reports,'releaseGatesPending':'Original same-job 20/20 A/A,48 B/C,eight supplemental true-result repeatability gates, genuine signed acceptance, CI and all 11 hosted checks/exact assets. No promotion from this screen.'}
(root/'screen-summary.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out,indent=2));sys.exit(1 if failures else 0)
