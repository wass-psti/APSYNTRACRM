"""Hard causal and functional prerequisite checks for full qualification."""
from pathlib import Path
from collections import Counter
import json,sys
from cp_crm_02d21_identity_account import account,compare,sig,AUTH,unit
unit()
root=Path(sys.argv[1]);gates=[];evidence={}
def gate(name,ok,detail=None):gates.append({'name':name,'passed':bool(ok),'detail':detail})
def rows(p,prefix):return [json.loads(l[len(prefix):]) for l in p.read_text().splitlines() if l.startswith(prefix)]
def one(p,prefix):
 a=rows(p,prefix);assert len(a)==1,prefix;return a[0]
def raw_status(p,expected):
 ds=[l.split('\t') for l in p.read_text().splitlines()];assert len(ds)==len(expected) and {s[0] for s in ds}==set(expected) and all(s[1]=='0' for s in ds)
def get_account(path,pre=None):
 x=one(path,'AUTH_IDENTITY_EVIDENCE ');assert x['calls']==one(path,'ALL_RPC_TIMELINE ')
 a=account(x['calls'],x['origins'],x['responses'],pre)
 return a
# Equal-window true request identity; both prior combined reference and new candidate.
arms=('baseline','clear')
try:raw_status(root/'window/status.tsv',[f'artifacts/window/{w}-{a}.log' for w in (1440,390) for a in arms]);gate('four real equal windows (current baseline and Clear candidate)',True)
except Exception as e:gate('four real equal windows (current baseline and Clear candidate)',False,str(e))
for w in (1440,390):
 data={}
 for arm in arms:
  label=f'{w}/{arm}'
  try:
   x=one(root/'window'/f'{w}-{arm}.log','EQUAL_WINDOW_EVIDENCE ');start=x['start'];finish=x['finish'];scope=start['scope'];calls=x['calls'];a=account(calls,finish['auth'],x['authResponses'])
   assert scope==finish['scope'] and start['ids']==finish['ids'] and 40000<=finish['mono']-start['mono']<=40100 and not start['drawer'] and not finish['drawer']
   assert scope['signedIn'] and scope['edit'] and scope['visible']=='visible' and scope['actor']==scope['contextActor'] and scope['route']=='#/boards/'+scope['board']
   assert Counter(m['kind'] for m in a['matched'] if m['kind']!='platform')==Counter({'startup':1,'directory':1,'reconcile':1})
   initial=x['initialResponse'];assert initial['completed'] and initial['at']<=start['at'];origin=next(m for m in a['matched'] if m['call']['qaRpcId']==initial['id']);assert origin['kind']=='platform' and origin['call']['at']<=initial['at']
   life=finish['lifecycle'];assert life and life[0]['kind']=='connect' and life[0]['route']=='#/overview' and life[0]['at']<start['at'] and all(o['userId']==scope['actor'] and o['workspaceId']==scope['workspace'] for o in life) and all(o['route']==scope['route'] for o in life[1:])
   during=[p for p in life if start['at']<=p['at']<=finish['at']];assert any(p['kind']=='connect' for p in during) and any(p['kind']=='reconnect' for p in during)
   phases=finish['notificationPhases'];assert any(p['kind']=='full-complete' and p['at']<start['at'] for p in phases)
   polls=[p for p in phases if p['kind']=='poll' and start['at']<=p['at']<=finish['at']];assert polls and all(p['force'] is False and p['userId']==scope['actor'] and p['workspaceId']==scope['workspace'] and p['route']==scope['route'] for p in polls)
   window=[c for c in calls if start['at']<=c['at']<=finish['at'] and c.get('qaRpcId')!=initial['id']]
   # Any exact initial verified response at timestamp equal to window start belongs
   # to the setup phase by explicit ID; never exclude any other request.
   win_platform=sum(c['rpc']==AUTH and c.get('qaRpcId') in a['platformIds'] for c in window)
   win_causal=Counter(sig(c) for c in window if not(c['rpc']==AUTH and c.get('qaRpcId') in a['platformIds']))
   notifications={'intracom_list_v1','chatroom_list_conversations_v1','tl03_quotation_pending_approvals','fueltrans_notification_inbox_v1','wm_board_update_inbox_v3'}
   notif=[c for c in calls if c['rpc'] in notifications];observed=finish['notificationOrigins']
   for name in notifications:
    cc=[c for c in notif if c['rpc']==name];oo=[o for o in observed if o['name']==name];assert len(cc)==len(oo)>=1 and all(c['args']==o['args'] and 0<=c['at']-o['at']<=100 and o['stack'] for c,o in zip(cc,oo))
   wn=Counter(sig(c) for c in window if c['rpc'] in notifications);assert any(c['rpc']=='fueltrans_notification_inbox_v1' for c in window)
   assert not x['errors']
   data[arm]=(a,win_platform,win_causal,wn,len(polls),Counter(p['kind'] for p in during),scope)
   evidence[label]={'fullRaw':dict(a['raw']),'loadedRaw':dict(a['rawLoaded']),'matched':a['matched'],'windowRaw':dict(Counter(sig(c) for c in window)),'windowCausal':dict(win_causal),'windowPlatform':win_platform,'polls':polls,'lifecycle':during}
   gate(label+' exact verified ID/scope/actual scheduler',True)
  except Exception as e:gate(label+' exact verified ID/scope/actual scheduler',False,str(e))
 if len(data)!=2:gate(f'{w} complete equal windows',False);continue
 for arm in ('clear',):
  try:
   b=data['baseline'];a=data[arm];compare(b[0],a[0]);assert a[1]<=b[1] and a[2]==b[2] and a[3]==b[3] and a[4]==b[4] and all(1<=a[5][k]<=b[5][k] for k in ('connect','reconnect')) and a[6]==b[6];gate(f'{w}/{arm} causal and equal lifecycle full parity',True)
  except AssertionError as e:gate(f'{w}/{arm} causal and equal lifecycle full parity',False,str(e))
# Direct Clear canonical restoration, independent controls and direct CAS.
conditions=[(n,w,'') for n in (31,138) for w in (1440,390)]+[(138,w,'-autosave') for w in (1440,390)]
try:raw_status(root/'clear-functional/status.tsv',[f'artifacts/clear-functional/{n}-{w}-{a}{suffix}.log' for n,w,suffix in conditions for a in ('baseline','clear')]);gate('12 exact direct Clear lanes',True)
except Exception as e:gate('12 exact direct Clear lanes',False,str(e))
for n,w,suffix in conditions:
 data={}
 for arm in ('baseline','clear'):
  tag=f'{n}/{w}/{arm}{suffix}';path=root/'clear-functional'/f'{n}-{w}-{arm}{suffix}.log'
  try:
   initial=one(path,'CLEAR_INITIAL_CANONICAL ');proofs=rows(path,'CLEAR_RESTORATION_PROOF ');phases=rows(path,'CLEAR_RPC_PHASE ');pre=one(path,'CLEAR_READ_ONLY_RPC_TIMELINE ');a=get_account(path,pre)
   positive=arm=='clear' and n==138;count=1 if suffix else 2
   assert len(proofs)==len(phases)==count and all(p['canonical']==initial and p['positive']==positive for p in proofs)
   for p in proofs:
    q=p['proof']
    if positive:assert all(q[k] for k in ('shell','content','input','A','head','add','heading','scroll','B','BRows','rail')) and q['mountDelta']==0 and len(q['activations'])==1 and q['attempts'][0]['restored']
    else:assert not q['inputConnected'] and not q['activations']
   # Approved causal zero projection RPC: ONLY exact observed PlatformSync
   # reconnect request IDs may be accounted separately; unknown or mandatory
   # background/reconciliation/notification/Board requests are hard failures.
   assert all(all(c['rpc']==AUTH and c.get('qaRpcId') in a['platformIds'] for c in p['calls']) for p in phases)
   assert not any('wm_set_board_cell' in c['rpc'] for c in pre)
   if suffix:
    owner=one(path,'CLEAR_REACTIVATED_AUTOSAVE_OWNER ');active=one(path,'CLEAR_AUTOSAVE_EDITOR_OWNERSHIP_PASS ');saved=one(path,'CLEAR_RESTORED_AUTOSAVE_PASS ');response=one(path,'CLEAR_AUTOSAVE_CONFIRMED_RESPONSE ')
    assert owner['connected'] and owner['virtual']=='true' and owner['count']=='131' and owner['activated']==int(positive) and owner['models']==owner['mounted'] and len(owner['models'])==1
    assert all(active['beforeOwner'][k] and active['activatedOwner'][k] for k in ('table','body','row','input','rail','mountsUnchanged','activationsUnchanged')) and active['beforeOwner']['formInsideRow'] is None and active['activatedOwner']['formInsideRow'] and active['beforeOwner']['model']['models']==active['activatedOwner']['model']['models']==owner['models']
    assert response['status']==200 and response['elapsed']<=15000 and response['settled'] and saved['persisted']==response['persisted']=='Restored model synthetic edit' and saved['changed']==1 and saved['unchanged']==0 and len(saved['writes'])==1
   else:
    ctrl=one(path,'CLEAR_RESTORED_NATIVE_CONTROLS_PASS ');fallback=one(path,'CLEAR_SELECTED_FALLBACK_PASS ');assert all(ctrl[k] for k in ('editorDiscard','vertical','rail','selection')) and not fallback['inputConnected'] and not fallback['activations']
   data[arm]=(initial,a);evidence[tag]={'raw':dict(a['raw']),'matched':a['matched'],'phases':phases};gate(tag+' exact canonical/ownership/controls/causal zero/real CAS',True)
  except Exception as e:gate(tag+' exact canonical/ownership/controls/causal zero/real CAS',False,str(e))
 if len(data)==2:
  try:assert data['baseline'][0]==data['clear'][0];compare(data['baseline'][1],data['clear'][1]);gate(f'{n}/{w}{suffix} exact canonical and causal parity',True)
  except AssertionError as e:gate(f'{n}/{w}{suffix} exact canonical and causal parity',False,str(e))
 else:gate(f'{n}/{w}{suffix} complete direct Clear arms',False)
out={'gates':gates,'passed':sum(g['passed'] for g in gates),'failed':sum(not g['passed'] for g in gates),'rawEvidence':evidence}
(root/'02d24-prerequisite-summary.json').write_text(json.dumps(out,indent=2));print(json.dumps({k:v for k,v in out.items() if k!='rawEvidence'},indent=2));raise SystemExit(bool(out['failed']))
