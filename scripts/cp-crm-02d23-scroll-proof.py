"""Validate every real scroll sample; no sample or failed gate excluded."""
from pathlib import Path
from copy import deepcopy
import json,sys,math
def close(a,b,tol=1):return isinstance(a,(float,int)) and isinstance(b,(float,int)) and math.isfinite(a) and math.isfinite(b) and abs(a-b)<=tol
def validate(p,offset,expected):
 assert p['offset']==offset and p['expectedId']==expected and p['geometry']['id']==expected and p['geometry']['offset']==offset
 assert p['startFrame']<=p['begin']<=p['dispatchEnd']<=p['first']['measuredAt']<p['second']['measuredAt']==p['endAt']
 assert close(p['elapsed'],p['endAt']-p['begin'],0.00001)
 z=p['placement']; assert z['physicalRowHeight']>0 and math.isfinite(z['physicalRowHeight']) and z['pitch']>0
 if z['virtual']:
  n,a,b=z['logicalCount'],z['start'],z['end'];assert all(isinstance(v,int) for v in (n,a,b)) and 0<=a<b<=n
  assert z['pitch'] in (36,44,72,108) and (a>0 or b<n)
  if a>0:assert z['aboveHeight']==a*z['pitch'] and z['abovePitch']==z['pitch']
  else:assert z['aboveHeight'] is None and z['abovePitch'] is None
  if b<n:assert z['belowHeight']==(n-b)*z['pitch'] and z['belowPitch']==z['pitch']
  else:assert z['belowHeight'] is None and z['belowPitch'] is None
 else:
  assert z['pitch']==z['physicalRowHeight']
  assert all(z[k] is None for k in ('logicalCount','start','end','aboveHeight','belowHeight','abovePitch','belowPitch'))
 assert close(p['requested'],0 if offset==0 else z['top']+offset*z['pitch'],0.00001)
 assert close(p['targetY'],max(0,min(p['initialMax'],p['requested'])),0.00001)
 assert p['noMotion']==close(p['initialY'],p['targetY'])
 assert close(p['geometry']['scrollY'],p['targetY']) and p['geometry']['scrollY']==p['second']['y'] and p['geometry']['maxScrollY']==p['second']['maxScrollY']
 assert p['maxObserverWorkMs']<=2 and 0<=p['maxObserverWorkMs']<=p['observerWorkMs']
 frames=p['frames'];assert len(frames)>=2 and frames[-2]==p['first'] and frames[-1]==p['second']
 prev=p['startFrame']
 for f in frames:
  assert f['raf']>prev and close(f['interval'],f['raf']-prev,.00001) and f['raf']<=f['receive']<=f['measuredAt']
  assert close(f['probeWorkMs'],f['measuredAt']-f['receive'],.00001) and f['probeWorkMs']>=0
  prev=f['raf']
 for f in frames[-2:]:
  r=f['actualRect'];v=f['viewport']
  assert f['destination'] and f['eventReady'] and f['id']==expected and f['visible'] and close(f['y'],p['targetY'])
  assert r['height']>0 and r['width']>0 and r['bottom']>0 and r['top']<v[1] and r['right']>0 and r['left']<v[0]
 if not p['noMotion']:
  assert any(e['trusted'] and p['begin']<=e['eventStamp']<=e['receive']<=p['first']['receive'] and close(e['y'],p['targetY']) for e in p['events'])
 assert p['legacy']=='not measured: separate driver calls would alter observed workload'
def unit():
 f={'raf':16,'receive':16.1,'measuredAt':16.2,'interval':16,'y':100,'maxScrollY':600,'id':'row','visible':True,'actualRect':{'top':3,'bottom':47,'left':0,'right':180,'width':180,'height':44},'viewport':[390,420],'destination':True,'eventReady':True,'probeWorkMs':.1}
 g={**f,'raf':32,'receive':32.1,'measuredAt':32.2}
 p={'offset':20,'expectedId':'row','placement':{'virtual':False,'top':0,'physicalRowHeight':5,'pitch':5,'logicalCount':None,'start':None,'end':None,'aboveHeight':None,'belowHeight':None,'abovePitch':None,'belowPitch':None},'geometry':{'id':'row','offset':20,'scrollY':100,'maxScrollY':600},'startFrame':0,'begin':.1,'dispatchEnd':.2,'targetY':100,'requested':100,'initialMax':600,'initialY':0,'noMotion':False,'first':f,'second':g,'frames':[f,g],'endAt':32.2,'elapsed':32.1,'maxObserverWorkMs':.05,'observerWorkMs':.09,'events':[{'trusted':True,'eventStamp':1,'receive':2,'y':100}],'legacy':'not measured: separate driver calls would alter observed workload'}
 validate(p,20,'row')
 q=deepcopy(p);q['initialY']=100;q['noMotion']=True;q['events']=[];validate(q,20,'row')
 mutations=[lambda x:x['events'][0].update(trusted=False),lambda x:x['events'][0].update(y=12),lambda x:x['events'][0].update(eventStamp=-1),lambda x:x['second'].update(id='wrong'),lambda x:x['second']['actualRect'].update(bottom=-3),lambda x:x['second'].update(y=90),lambda x:x.update(noMotion=True),lambda x:x['second'].update(raf=16),lambda x:x.update(elapsed=0),lambda x:x.update(maxObserverWorkMs=3),lambda x:x['frames'].pop(),lambda x:x.update(targetY=400)]
 for mutate in mutations:
  q=deepcopy(p);mutate(q)
  try:validate(q,20,'row')
  except (AssertionError,KeyError,TypeError):continue
  raise AssertionError('invalid evidence passed')
 # Virtual pitch proof is independent of physical mounted row height.
 q=deepcopy(p);q['placement']={'virtual':True,'top':-620,'physicalRowHeight':39,'pitch':36,'logicalCount':130,'start':10,'end':40,'aboveHeight':360,'belowHeight':3240,'abovePitch':36,'belowPitch':36};validate(q,20,'row')
 for k,value in [('aboveHeight',390),('belowPitch',39),('pitch',39),('end',140)]:
  bad=deepcopy(q);bad['placement'][k]=value
  try:validate(bad,20,'row')
  except AssertionError:continue
  raise AssertionError('invalid virtual pitch evidence passed')
 print('VISIBLE_SCROLL_PROOF_CONTRACTS_PASS 16 negatives, moving/stationary/virtual positive')
def evaluate(root,mode):
 errors=[];count=0
 expected=[(n,w,i,a) for n in (138,31) for w in (1440,390) for i in (range(1,4) if mode=='aa' else range(1,7)) for a in (('A','B') if mode=='aa' else ('baseline','clear'))]
 for n,w,i,a in expected:
  name=(f'02c6-aa-{n}-{w}-{i}-{a}.log' if mode=='aa' else f'{n}-{w}-{i}-{a}.log')
  try:
   lines=(root/name).read_text().splitlines()
   proofs=[json.loads(l[len('VISIBLE_SCROLL_PROOF '):]) for l in lines if l.startswith('VISIBLE_SCROLL_PROOF ')]
   metrics=[json.loads(l[len('ACTUAL_BOARD_NOOP_SCREEN '):]) for l in lines if l.startswith('ACTUAL_BOARD_NOOP_SCREEN ')]
   assert len(proofs)==4 and len(metrics)==1
   m=metrics[0];offsets=([110,90,50,0] if n==138 else [20,15,5,0])
   for p,offset,v,g in zip(proofs,offsets,m['verticalScroll'],m['verticalGeometry']):
    validate(p,offset,'12345678-0000-4000-8000-'+str(100+offset).zfill(12));assert p['elapsed']==v and p['geometry']==g
    count+=1
   assert len(m['verticalScroll'])==len(m['verticalGeometry'])==4
  except Exception as e:errors.append({'trial':name,'error':repr(e)})
 out={'mode':mode,'expectedTrials':len(expected),'expectedScrollProofs':4*len(expected),'validatedScrollProofs':count,'errors':errors,'passed':not errors and count==4*len(expected)}
 (root/'visible-scroll-validation.json').write_text(json.dumps(out,indent=2));print(json.dumps(out,indent=2));return out['passed']
if __name__=='__main__':
 unit()
 if len(sys.argv)>1:raise SystemExit(not evaluate(Path(sys.argv[1]),sys.argv[2]))
