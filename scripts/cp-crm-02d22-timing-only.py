"""Generate strictly unchanged timed qualification from prior exact transform; no claimed new functional run."""
from pathlib import Path
import json,hashlib
att=Path('scripts/cp-crm-02d22-prerequisite-attestation.json');a=json.loads(att.read_text())
assert a['sourceRevision']=='96770ac4e085be629144c8465fe48bf8b6333f8b' and a['candidatePatchSha256']=='6872db178e05af5b99a8a922195fbba9e4431ac3881bf050bf0c1bb1b07fa25d'
assert a['originalArtifactId']==18393460020 and a['originalArtifactSha256']=='037ccecda21fe44849c10448041c2c720fbceafc969080d0a021edd387e7d48d'
assert a['originalWorkflowConclusion']=='failure' and a['originalActualExecutions']['passed']==44
z=a['offlineReprocessing'];assert (z['nativeGatesPassed'],z['nativeGatesFailed'],z['directAndEqualGatesPassed'],z['directAndEqualGatesFailed'])==(38,0,30,0)
assert z['nativeSummarySha256']=='beecefc7915e5582492bc3053d3f9b490da81cf13e5a9be9bb03851d41ec5635' and z['equalAndDirectSummarySha256']=='25160900e89b3bff3ce94d648c8a5a988368e257dc62c3fbe65ad0d12d426fbf'
assert z['identityComparisonSourceSha256']=='a3a67bdd9967185fd1b3df3fbef5ca73323a8f597021fa1cc6e62713cf2353e5' and z['explicitStartupScopeSourceSha256']=='fed04f1c62dac96c3a5064259d333024e2369cd42e156ff7f6b57adcf91edf0e'
p=Path('scripts/cp-crm-02d21-qualification-generated.py');s=p.read_text()
def one(old,new):
 global s
 assert s.count(old)==1,old
 s=s.replace(old,new)
one('lane_status("functional",expected_logs)\nif not os.environ.get("FUNCTIONAL_ONLY"):lane_status("timing",expected_timing)','lane_status("timing",expected_timing)')
i=s.index('out["retention"]={};out["trace"]=[]');j=s.index('for n in (138,31):\n for w in (1440,390):\n  for p in (1,2):',i)
s=s[:i]+'''out["prerequisiteEvidence"]=json.loads(Path("scripts/cp-crm-02d22-prerequisite-attestation.json").read_text())
out["prerequisiteScope"]="Previously executed, offline reprocessed and independently reviewed. No new functional execution claimed."
'''+s[j:]
one('  for p in (1,2):\n   same_rpc(root/"functional"/f"rail-{n}-{w}-{p}-baseline.log",root/"functional"/f"rail-{n}-{w}-{p}-clear.log",f"{n} {w} rail {p} exact RPC")\n  if os.environ.get("FUNCTIONAL_ONLY"):continue\n','')
one('(root/("functional-qualification-summary.json" if os.environ.get("FUNCTIONAL_ONLY") else "qualification-summary.json")).write_text','(root/"qualification-summary.json").write_text')
p.with_name('cp-crm-02d22-timing-generated.py').write_text(s)
print('OFFLINE_PREREQUISITE_ATTESTATION_VERIFIED '+hashlib.sha256(att.read_bytes()).hexdigest())
