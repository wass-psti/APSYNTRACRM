import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const files = {
  "package.json": "a248e7105d3cd7acbd21140d2c4fab329f2dd226cf98232aedb25738df308b79",
  "package-lock.json": "57f9dd2fd51d92741a5a0dc9cfc1a64571e83b4870c49eb553e7129584c9e439",
  ".github/workflows/cp-chatroom-legacy-review.yml": "d996c884128319a3134e580ecdc9fafcd72c477b77aa3203265bcb9d19c04510",
  "scripts/chatroom-legacy-review/qualify.mjs": "43dd3ef20406d551a885a28b9f442c92ac0ab4bcf7cadfa2aae0eafa52cfecab"
};
const after = {
  "package.json": "9440846a7bf4c54ad45b6106f33c20666bd217746c02defe4ff5164bae667d33",
  ".github/workflows/cp-chatroom-legacy-review.yml": "2cee22f54e19b876c27ba055629d56d9bd4b8a32ca756a6edb69f60adeee7b96",
  "scripts/chatroom-legacy-review/qualify.mjs": "a5d3df320ec507f594f20bed9265c4ebd27d67a35d2417298bc4701233daacd5"
};
const sha = s => createHash('sha256').update(s).digest('hex');
const at = p => resolve(root,p);
const read = p => readFileSync(at(p),'utf8').replace(/\r\n/g,'\n');
const mode = process.argv[2] || '--source-only';
assert.ok(['--source-only','--apply','--verify-lock'].includes(mode),'Unknown mode');
if (mode === '--verify-lock') {
  for (const [p,h] of Object.entries(after)) assert.equal(sha(read(p)),h,`Unexpected patched source: ${p}`);
  const lock=JSON.parse(read('package-lock.json'));
  const wanted={'reamkit':'1.37.1','cross-spawn':'7.1.1','minimatch':'11.0.10'};
  const versions={};
  for (const name of [...Object.keys(wanted),'fast-xml-parser']) {
    const entries=Object.entries(lock.packages).filter(([p])=>p.endsWith('/'+name));
    assert.ok(entries.length,`Missing ${name}`);
    for (const [p,v] of entries) {
      if(name==='fast-xml-parser') {
        const match=/^(\d+)\.(\d+)\.(\d+)$/.exec(v.version);
        assert.ok(match && +match[1]===5 && (+match[2]>12 || (+match[2]===12 && +match[3]>=1)),`Unexpected parser version: ${p} ${v.version}`);
      } else assert.equal(v.version,wanted[name],p);
    }
    versions[name]=entries.map(([path,v])=>({path,version:v.version,dev:v.dev===true}));
  }
  const before=JSON.parse(read('artifacts/r142-dependency-v11-before/package-lock.json'));
  const all=new Set([...Object.keys(before.packages),...Object.keys(lock.packages)]);
  const changed=[...all].filter(p=>p&&JSON.stringify(before.packages[p])!==JSON.stringify(lock.packages[p])).sort().map(p=>({path:p,before:before.packages[p]?.version??null,after:lock.packages[p]?.version??null}));
  const evidence={status:'LOCK_TARGETS_PASS',versions,changed_packages:changed,audit_verified:false,build_verified:false};
  writeFileSync(at('artifacts/r142-dependency-v11-lock-result.json'),JSON.stringify(evidence,null,2)+'\n');
  console.log(JSON.stringify(evidence,null,2));
  process.exit(0);
}
for (const [p,h] of Object.entries(files)) assert.equal(sha(read(p)),h,`Baseline changed: ${p}; stop and review rather than overwrite.`);
const manifest=JSON.parse(read('package.json'));
assert.equal(manifest.devDependencies.reamkit,'1.36.1');
assert.ok(!manifest.overrides);
manifest.devDependencies.reamkit='1.37.1';
manifest.overrides={'cross-spawn':'7.1.1','minimatch':'11.0.10'};
const changes={
  'package.json': JSON.stringify(manifest,null,2)+'\n',
  '.github/workflows/cp-chatroom-legacy-review.yml':read('.github/workflows/cp-chatroom-legacy-review.yml').replace('reamkit@1.36.1','reamkit@1.37.1').replace("      - 'scripts/chatroom-legacy-review/**'", "      - 'package.json'\n      - 'package-lock.json'\n      - 'scripts/chatroom-legacy-review/**'").replace('--omit=dev --audit-level=high','--omit=dev --audit-level=moderate'),
  'scripts/chatroom-legacy-review/qualify.mjs':read('scripts/chatroom-legacy-review/qualify.mjs').replace('"1.36.1"','"1.37.1"')
};
for (const [p,s] of Object.entries(changes)) assert.equal(sha(s),after[p],`Patch mismatch: ${p}`);
if(mode==='--source-only') {
  console.log(JSON.stringify({status:'SOURCE_ONLY_PASS',files_verified:4,planned_changes:Object.keys(changes),lockfile_generated:false},null,2));
  process.exit(0);
}
const backup=at('artifacts/r142-dependency-v11-before');
assert.ok(!existsSync(backup),'Backup already exists; do not overwrite. Review prior attempt.');
mkdirSync(backup,{recursive:true});
for(const p of Object.keys(files)) { const dest=resolve(backup,p);mkdirSync(dirname(dest),{recursive:true});copyFileSync(at(p),dest); }
for(const [p,s] of Object.entries(changes)) writeFileSync(at(p),s,'utf8');
console.log(JSON.stringify({status:'PATCH_APPLIED',changed_files:Object.keys(changes),backup:'artifacts/r142-dependency-v11-before',lockfile_generated:false,registry_resolution_verified:false},null,2));
