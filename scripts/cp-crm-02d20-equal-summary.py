"""Equal-window lifecycle and actual non-platform RPC validation. Not release qualification."""
import json,sys
from pathlib import Path
from collections import Counter
from cp_crm_02d20_causal import account,exact_causal,classify,signature,NOTIFICATIONS,unit
unit()
root=Path(sys.argv[1]);out={'scope':'synthetic equal-window read-only causal measurement validation; prior performance remains failed','gates':[],'lanes':{}}
def gate(name,ok,detail=None):out['gates'].append({'name':name,'passed':bool(ok),'detail':detail})
def once(path,prefix):
 hits=[json.loads(l[len(prefix):]) for l in path.read_text().splitlines() if l.startswith(prefix)]
 assert len(hits)==1,prefix
 return hits[0]
def counter(seq):return Counter(signature(c) for c in seq)
def serialize(a):return {k:dict(v) if isinstance(v,Counter) else v for k,v in a.items()}
arms=('baseline','combined','clear')
states=[l.split('\t') for l in (root/'status.tsv').read_text().splitlines()]
expected=[f'artifacts/window/{w}-{a}.log' for w in (1440,390) for a in arms]
gate('all six exact fresh lanes pass',len(states)==len(expected) and {x[0] for x in states}==set(expected) and all(x[1]=='0' for x in states),states)
for width in (1440,390):
 allarms={}
 for arm in arms:
  label=f'{width}/{arm}'
  try:
   x=once(root/f'{width}-{arm}.log','EQUAL_WINDOW_EVIDENCE ');start=x['start'];finish=x['finish'];calls=x['calls'];scope=start['scope']
   assert width==x['width'] and x['total']==138 and scope==finish['scope'] and start['ids']==finish['ids'] and not start['drawer'] and not finish['drawer'] and not x['errors']
   assert 40000<=finish['mono']-start['mono']<=40100
   assert all(c['at']<=finish['at'] for c in calls),'late sample outside captured endpoint'
   full=account(calls,finish['auth']);assert full['mandatory']==Counter({'startup':1,'directory':1})
   # First connect & the actual scheduled reconnect lifecycle remain present.
   life=finish['lifecycle'];assert life and life[0]['kind']=='connect'
   assert all(o['userId']==scope['actor'] and o['workspaceId']==scope['workspace'] and o['route']==scope['route'] for o in life)
   before=[l for l in life if l['at']<start['at'] and l['kind']=='connect'];during=[l for l in life if start['at']<=l['at']<=finish['at']]
   assert before and any(l['kind']=='connect' for l in during) and any(l['kind']=='reconnect' for l in during)
   auth_platform=[m for m in full['matched'] if m['kind']=='platform'];assert auth_platform and all(m['origin']['route']=='#/boards' for m in auth_platform)
   # Existing notification source startup and actual automatic (not forced) poll observed.
   phases=finish['notificationPhases'];assert any(p['kind']=='full-complete' and p['at']<start['at'] for p in phases)
   polls=[p for p in phases if p['kind']=='poll' and start['at']<=p['at']<=finish['at']]
   assert polls and all(p['force'] is False and p['userId']==scope['actor'] and p['workspaceId']==scope['workspace'] and p['route']==scope['route'] for p in polls)
   notification_calls=[c for c in calls if c['rpc'] in NOTIFICATIONS]
   observed=finish['notificationOrigins'];assert len(notification_calls)==len(observed)
   # Group by exact RPC and exact arguments; no notification call is excluded.
   for name in NOTIFICATIONS:
    nc=[c for c in notification_calls if c['rpc']==name];no=[o for o in observed if o['name']==name]
    assert len(nc)==len(no)>=1
    assert all(0<=c['at']-o['at']<=100 and c['args']==o['args'] and o['stack'] for c,o in zip(nc,no))
   window=[c for c in calls if start['at']<=c['at']<=finish['at']]
   platform_times={m['call']['at'] for m in auth_platform}
   win_causal=counter(c for c in window if not(c['rpc']=='wm_auth_access_context' and c['at'] in platform_times))
   win_platform=sum(c['rpc']=='wm_auth_access_context' and c['at'] in platform_times for c in window)
   win_notifications=counter(c for c in window if c['rpc'] in NOTIFICATIONS)
   assert any(c['rpc']=='fueltrans_notification_inbox_v1' for c in window),'actual periodic notification RPC absent'
   allarms[arm]={'full':full,'windowCausal':win_causal,'windowPlatform':win_platform,'windowNotifications':win_notifications,'windowRaw':counter(window),'lifecycle':life,'polls':polls,'beforeConnect':len(before),'windowConnect':sum(l['kind']=='connect' for l in during),'windowReconnect':sum(l['kind']=='reconnect' for l in during)}
   gate(label+' exact scope, real time, first connect,reconnect,poll and observed RPC evidence',True)
   out['lanes'][label]={'scope':scope,'raw':serialize(full),'windowCausal':dict(win_causal),'windowPlatform':win_platform,'windowNotifications':dict(win_notifications),'windowRaw':dict(counter(window)),'life':life,'notificationPolls':polls,'duration':finish['mono']-start['mono']}
  except (AssertionError,ValueError,OSError,KeyError,TypeError) as e:gate(label+' exact scope and lifecycle evidence',False,str(e))
 if len(allarms)!=3:gate(f'{width} exact three-arm accounts',False);continue
 b=allarms['baseline']
 for arm in ('combined','clear'):
  a=allarms[arm];label=f'{width}/{arm}'
  try:exact_causal(b['full'],a['full']);gate(label+' exact mandatory, all non-platform full RPC and no platform increase',True)
  except AssertionError as e:gate(label+' exact mandatory, all non-platform full RPC and no platform increase',False,str(e))
  gate(label+' exact non-platform equal-window RPC',a['windowCausal']==b['windowCausal'])
  gate(label+' exact periodic notification RPC and poll count',a['windowNotifications']==b['windowNotifications'] and len(a['polls'])==len(b['polls']))
  gate(label+' initial connect preserved, no lifecycle increase in equal window',a['beforeConnect']==b['beforeConnect'] and 1<=a['windowConnect']<=b['windowConnect'] and 1<=a['windowReconnect']<=b['windowReconnect'] and a['windowPlatform']<=b['windowPlatform'])
out['passed']=sum(g['passed'] for g in out['gates']);out['failed']=len(out['gates'])-out['passed']
(root.parent/'equal-window-summary.json').write_text(json.dumps(out,indent=2))
print(json.dumps(out,indent=2));raise SystemExit(bool(out['failed']))
