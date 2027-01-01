"""Strict diagnostic-only causal RPC accounting; raw counts are never discarded."""
from collections import Counter
import json,sys,zipfile
from pathlib import Path
AUTH='wm_auth_access_context'
NOTIFICATIONS={'intracom_list_v1','chatroom_list_conversations_v1','tl03_quotation_pending_approvals','fueltrans_notification_inbox_v1','wm_board_update_inbox_v3'}
def signature(c):
 return json.dumps({k:c.get(k) for k in ('rpc','args','receipt')},sort_keys=True)
def classify(calls,origins):
 a=[c for c in calls if c['rpc']==AUTH]
 assert len(a)==len(origins),'missing or duplicate origin'
 assert all(x['at']<y['at'] for x,y in zip(a,a[1:])) and all(x['at']<y['at'] for x,y in zip(origins,origins[1:])),'ambiguous order'
 matched=[]
 for c,o in zip(a,origins):
  assert c['args']=={} and 0<=c['at']-o['at']<=100,'unmatched actual auth RPC'
  stack=' '.join(o['stack']);assert 'DomainApi.context' in stack and '/frontend/data.js:' in stack
  kinds=[]
  if 'refreshVerifiedWorkspace' in stack:kinds.append('startup')
  if 'WorkspaceLifecycleClient.directory' in stack and 'WorkspaceLifecycleClient.signed' in stack:kinds.append('directory')
  if all(x in stack for x in ('verifyBoardInlineWrite','persistBoardInlineCell')):kinds.append('verifier')
  if all(x in stack for x in ('PlatformSync.authenticate','PlatformSync.connectOnce','PlatformSync.connect','/frontend/platform-sync.js:')):kinds.append('platform')
  assert len(kinds)==1,'unknown or mixed auth origin'
  k=kinds[0];assert o['source']==('startup' if k=='startup' else 'context')
  if k in ('startup','directory'):assert o['route']=='#/overview' and o['generation']==(0 if k=='startup' else 1)
  elif k=='verifier':assert o['route']=='#/boards' and o['generation']==2
  else:assert o['route'] in ('#/boards','#/overview') and o['generation']==2
  matched.append({'call':c,'origin':o,'kind':k})
 return matched
def account(calls,origins,prewrite=None):
 matched=classify(calls,origins);platform={m['call']['at'] for m in matched if m['kind']=='platform'}
 assert len(platform)==sum(m['kind']=='platform' for m in matched)
 def counts(seq):
  return Counter(signature(c) for c in seq if not(c['rpc']==AUTH and c['at'] in platform))
 def raw(seq):return Counter(signature(c) for c in seq)
 return {'mandatory':Counter(m['kind'] for m in matched if m['kind']!='platform'),'causal':counts(calls),'pre':counts(prewrite) if prewrite is not None else None,'platform':len(platform),'raw':raw(calls),'rawLoaded':raw([c for c in calls if c.get('loaded')]),'matched':matched}
def exact_causal(base,cand):
 assert base['mandatory']==cand['mandatory'],'mandatory auth changed'
 assert base['causal']==cand['causal'],'non-platform request changed'
 assert base['pre']==cand['pre'],'prewrite request changed'
 assert cand['platform']<=base['platform'],'candidate lifecycle request increase'
def retrospective(path):
 out={};z=zipfile.ZipFile(path);doc=json.loads(z.read('functional-provenance-summary.json'))
 for key,l in doc['lanes'].items():
  assert l['full'] and l['origins'] and l['prewrite'] is not None
  assert all(not p['phase']['calls'] for p in l['phases']),'original zero Clear request gate'
  a=account(l['full'],l['origins'],l['prewrite'])
  assert a['mandatory']==Counter({'startup':1,'directory':1,**({'verifier':1} if key.endswith('-autosave') else {})})
  out[key]=a
 for key,a in out.items():
  parts=key.split('/');parts[-1]='baseline-autosave' if key.endswith('-autosave') else 'baseline';exact_causal(out['/'.join(parts)],a)
 return out
def unit():
 def call(at):return {'rpc':AUTH,'args':{},'at':at,'loaded':True}
 def origin(at,k='platform',route='#/boards',generation=2):
  st={'platform':'PlatformSync.authenticate (/frontend/platform-sync.js:161) PlatformSync.connectOnce PlatformSync.connect','startup':'refreshVerifiedWorkspace','directory':'WorkspaceLifecycleClient.signed WorkspaceLifecycleClient.directory','verifier':'verifyBoardInlineWrite persistBoardInlineCell','unknown':'unknown','mixed':'PlatformSync.authenticate (/frontend/platform-sync.js:161) PlatformSync.connectOnce PlatformSync.connect verifyBoardInlineWrite persistBoardInlineCell'}[k]
  return {'at':at,'source':'startup' if k=='startup' else 'context','generation':generation,'route':route,'stack':['DomainApi.context (/frontend/data.js:697)',st]}
 def reject(fn):
  try:fn()
  except AssertionError:return
  raise AssertionError('negative case unexpectedly passed')
 x=[call(10),call(30),call(50)];o=[origin(5,'startup','#/overview',0),origin(25,'directory','#/overview',1),origin(45)]
 base=account(x,o);cand=account(x[:2],o[:2]);exact_causal(base,cand)
 # Verifier remains mandatory and may never be dropped/excluded.
 v=account(x[:2]+[call(60)],o[:2]+[origin(55,'verifier')]);reject(lambda:exact_causal(v,cand))
 reject(lambda:classify(x,o[:2]));reject(lambda:classify(x,o+[o[-1]]));reject(lambda:classify(x,[o[0],o[1],origin(45,'unknown')]))
 reject(lambda:classify(x,[o[0],o[1],origin(45,'mixed')]))
 reject(lambda:classify([x[0],x[1],call(30)],o));reject(lambda:classify(x,[o[0],o[1],origin(25)]))
 reject(lambda:classify(x,[o[0],o[1],origin(500)]));reject(lambda:classify(x,[o[0],o[1],origin(45,'platform','#/foreign',2)]))
 reject(lambda:exact_causal(cand,base));bad=account(x+[{'rpc':'fueltrans_notification_inbox_v1','args':{},'at':80}],o);reject(lambda:exact_causal(base,bad))
 print('CAUSAL_NEGATIVE_CONTRACTS_PASS 11; positive exact causal match PASS')
if __name__=='__main__':
 unit()
 if len(sys.argv)>1:
  a=retrospective(sys.argv[1])
  for k,v in a.items():print(k,'causal',sum(v['pre'].values()),sum(v['causal'].values()),'platform',v['platform'],'raw',sum(v['raw'].values()))
  print('RETROSPECTIVE_ONE_TO_ONE_12_PASS')
