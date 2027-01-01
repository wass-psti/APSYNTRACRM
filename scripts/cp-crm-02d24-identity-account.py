"""Match actual synthetic network request/response IDs, never guessed timing."""
from collections import Counter
import json
AUTH='wm_auth_access_context'
def sig(r):return json.dumps({k:r.get(k) for k in ('rpc','args','receipt')},sort_keys=True)
def account(calls,origins,responses,prewrite=None):
 auth=[c for c in calls if c['rpc']==AUTH]
 ids=[o.get('id') for o in origins];net=[c.get('qaRpcId') for c in auth];received=[r.get('id') for r in responses]
 assert ids and all(isinstance(i,str) and i.startswith('ctx-') for i in ids)
 assert len(ids)==len(set(ids))==len(net)==len(set(net))==len(received)==len(set(received)),'missing/duplicate origin, actual request or response'
 assert set(ids)==set(net)==set(received),'unmatched identity'
 om={o['id']:o for o in origins};rm={r['id']:r for r in responses};matched=[]
 for c in auth:
  i=c['qaRpcId'];o=om[i];r=rm[i];assert c['args']=={} and o['at']<=c['at']<=r['at']
  assert r['status']==200 and r['completed'] and r['active'] and r['actor']=='12345678-0000-4000-8000-000000000001' and r['workspace']=='00000000-0000-4000-8000-000000000001','actual signed-shaped response invalid'
  st=' '.join(__import__('re').sub(r'\?[^)\s]+(?=:\d+:\d+\)?$)','',line) for line in o['stack']);assert 'DomainApi.context' in st and '/frontend/data.js:' in st
  kinds=[]
  if 'refreshVerifiedWorkspace' in st:kinds.append('startup')
  if 'WorkspaceLifecycleClient.directory' in st and 'WorkspaceLifecycleClient.signed' in st:kinds.append('directory')
  if all(z in st for z in ('verifyBoardInlineWrite','persistBoardInlineCell')):kinds.append('verifier')
  if all(z in st for z in ('PlatformSync.authenticate','PlatformSync.connectOnce','PlatformSync.connect','/frontend/platform-sync.js:')):kinds.append('platform')
  if all(z in st for z in ('reconcilePlatformSync','PlatformSync.onInvalidate','PlatformSync.syncNow','PlatformSync.pollTick')):kinds.append('reconcile')
  assert len(kinds)==1,'unknown or mixed actual auth caller'
  k=kinds[0]
  assert o['source']==('startup' if k=='startup' else 'background' if k=='reconcile' else 'context')
  assert isinstance(o['generation'],int) and o['generation']>=0 and o['route'] in ('#/boards','#/overview')
  if k=='startup':assert o['generation']==0 and o['route']=='#/overview'
  if k=='directory':assert o['generation']==1 and o['route']=='#/overview'
  if k in ('verifier','reconcile'):assert o['route']=='#/boards' and o['generation']>=2
  if k=='platform':assert o['generation']>=2
  matched.append({'call':c,'origin':o,'response':r,'kind':k})
 platform={m['call']['qaRpcId'] for m in matched if m['kind']=='platform'}
 def causal(seq):return Counter(sig(c) for c in seq if not(c['rpc']==AUTH and c.get('qaRpcId') in platform))
 return {'mandatory':Counter((m['kind'],m['origin']['generation'],m['origin']['route']) for m in matched if m['kind']!='platform'),'causal':causal(calls),'pre':causal(prewrite) if prewrite is not None else None,'platform':len(platform),'platformIds':platform,'raw':Counter(sig(c) for c in calls),'rawLoaded':Counter(sig(c) for c in calls if c.get('loaded')),'matched':matched}
def compare(b,a):
 assert b['mandatory']==a['mandatory'],'mandatory auth changed'
 assert b['causal']==a['causal'],'exact non-platform request changed'
 assert b['pre']==a['pre'],'exact prewrite request changed'
 assert a['platform']<=b['platform'],'unexpected lifecycle request increase'
def unit():
 actor='12345678-0000-4000-8000-000000000001';workspace='00000000-0000-4000-8000-000000000001'
 def make(i,k,at):
  id='ctx-'+str(i);route='#/overview' if k in ('startup','directory') else '#/boards';gen={'startup':0,'directory':1}.get(k,2);source={'startup':'startup','reconcile':'background'}.get(k,'context')
  stack={'startup':'refreshVerifiedWorkspace','directory':'WorkspaceLifecycleClient.signed WorkspaceLifecycleClient.directory','verifier':'verifyBoardInlineWrite persistBoardInlineCell','platform':'PlatformSync.authenticate /frontend/platform-sync.js:161 PlatformSync.connectOnce PlatformSync.connect','reconcile':'reconcilePlatformSync PlatformSync.onInvalidate PlatformSync.syncNow PlatformSync.pollTick','unknown':'unknown','mixed':'verifyBoardInlineWrite persistBoardInlineCell PlatformSync.authenticate /frontend/platform-sync.js:161 PlatformSync.connectOnce PlatformSync.connect'}[k]
  return {'rpc':AUTH,'args':{},'at':at+119,'qaRpcId':id},{'id':id,'at':at,'source':source,'generation':gen,'route':route,'stack':['DomainApi.context /frontend/data.js:697',stack]},{'id':id,'at':at+130,'status':200,'completed':True,'active':True,'actor':actor,'workspace':workspace}
 def seq(*k):return tuple(list(q) for q in zip(*(make(i+1,kk,i*1000) for i,kk in enumerate(k))))
 def reject(fn):
  try:fn()
  except AssertionError:return
  raise AssertionError('negative unexpectedly passed')
 b=seq('startup','directory','platform','reconcile','verifier');a=seq('startup','directory','reconcile','verifier');compare(account(*b),account(*a))
 reject(lambda:account(b[0],b[1][:-1],b[2]));reject(lambda:account(b[0],b[1],b[2][:-1]))
 reject(lambda:account(b[0]+[b[0][-1]],b[1],b[2]));reject(lambda:account(*seq('startup','unknown')))
 reject(lambda:account(*seq('startup','mixed')));reject(lambda:compare(account(*b),account(*seq('startup','directory','reconcile'))))
 reject(lambda:compare(account(*b),account(*seq('startup','directory','verifier'))))
 reject(lambda:compare(account(*a),account(*b)))
 corrupt=[dict(r) for r in b[2]];corrupt[-1]['actor']='foreign';reject(lambda:account(b[0],b[1],corrupt))
 corrupt=[dict(r) for r in b[2]];corrupt[-1]['completed']=False;reject(lambda:account(b[0],b[1],corrupt))
 bad=[dict(r) for r in b[0]];bad[-1]['qaRpcId']='ctx-999';reject(lambda:account(bad,b[1],b[2]))
 print('EXACT_IDENTITY_NEGATIVE_CONTRACTS_PASS 11; positive 119ms association + mandatory reconciliation PASS')
if __name__=='__main__':unit()
