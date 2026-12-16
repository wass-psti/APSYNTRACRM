import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const p='scripts/chatroom-legacy-review/qualify.mjs';
const read=p=>readFileSync(p,'utf8').replace(/\r\n/g,'\n');
const sha=s=>createHash('sha256').update(s).digest('hex');
const original=read('artifacts/r142-dependency-v11-before/'+p);
assert.equal(sha(original),'43dd3ef20406d551a885a28b9f442c92ac0ab4bcf7cadfa2aae0eafa52cfecab','V11 backup mismatch');
const canonical=original.replace('"1.36.1"','"1.37.1"');
assert.equal(sha(canonical),'a5d3df320ec507f594f20bed9265c4ebd27d67a35d2417298bc4701233daacd5','Canonical source mismatch');
const current=read(p);
// Permit the known temporary Chrome launch patch, including whitespace differences, but no unrelated edits.
const normalized=current.replace(/browser\s*=\s*await\s+chromium\.launch\(\s*\{\s*headless:\s*true,\s*\.\.\.\(\s*process\.env\.R142_BROWSER_EXE\s*\?\s*\{\s*executablePath:\s*process\.env\.R142_BROWSER_EXE\s*\}\s*:\s*\{\s*\}\s*\)\s*,?\s*\}\s*\);/,'browser = await chromium.launch();');
assert.equal(sha(normalized),sha(canonical),'Unexpected current script changes; no write performed');
if(current!==canonical)writeFileSync(p,canonical,'utf8');
assert.equal(sha(read(p)),sha(canonical));
console.log('CANONICAL_QUALIFY_RESTORED');
