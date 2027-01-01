"""Only correct the timed comparison's stale expected revision; validate exact prior evidence identity."""
from pathlib import Path
import hashlib,json
a=Path('scripts/cp-crm-02d26-qualification-attestation.json')
d=json.loads(a.read_text())
assert d['sourceRevision']=='28abeb023027bd789df421173a4e1a09ec7b6fa0'
assert d['candidatePatchSha256']=='6872db178e05af5b99a8a922195fbba9e4431ac3881bf050bf0c1bb1b07fa25d'
assert d['priorActualRunId']==53132762495 and d['priorActualConclusion']=='failure'
assert d['priorArtifactId']==18398263611 and d['priorArtifactSha256']=='edd33e5a0673782b50f8dbc45f92edc2549dad5e323efad94f97856db2711a34'
assert d['functionalActual']=={'contextsPassed':12,'nativeGatesPassed':29,'directGatesPassed':10,'closureAndRailGatesPassed':12}
assert d['baselineActual']=={'contextsExitedZero':24,'visibleScrollProofsPassed':96,'allBaselineMode':True,'allExactRevision':True}
r=d['offlineRevisionOnly']
assert r['originalParserSha256']=='774ee6d95bcc85c51ddb69f2ea1e70635915a51bf3f2c7a3f92ec813a90fee1c' and r['correctedParserSha256']=='07f48e00ac80a5dced8f58b5b924dcdec4f0708f8b9b1fd516b779409f722085'
assert r['summarySha256']=='b90f50dace5b1943627637a4a4e6300d458dd35dc8b31dc45d942a50374df34a' and r['originalFailedSummarySha256']=='c7c0cf5122f3af3ff8e56eb9659bb22a8edd34e8f624c4962171fa5cb9db3094'
assert (r['original20Passed'],r['supplementalTrue8Passed'],r['nativeSupplemental20Passed'],r['rpcParityPassed'],r['errors'])==(20,8,20,4,0)
assert r['rawByteHashesSha256']=='a90b721e9b86aee074ab581d42b93b690012c6d24e6c58b41b78a3e0c65ac95c' and r['verifiedRawEntries']==75
assert r['visibleScrollValidationSha256']=='ae12935e6819f342925c59b81acd57eb3c242c188decc5fe0b3e9db1c10e0293'
p=Path('scripts/cp-crm-02d22-timing-generated.py');s=p.read_text()
old='m["revision"]=="96770ac4e085be629144c8465fe48bf8b6333f8b"'
new='m["revision"]=="'+d['sourceRevision']+'"'
assert s.count(old)==1
p.with_name('cp-crm-02d26-timing-generated.py').write_text(s.replace(old,new))
print('EXACT_PRIOR_FUNCTIONAL_AND_BASELINE_ATTESTATION '+hashlib.sha256(a.read_bytes()).hexdigest())
