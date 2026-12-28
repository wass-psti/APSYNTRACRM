import test from 'node:test';
import assert from 'node:assert/strict';
import {startupFailureDiagnostic} from '../startup-recovery-policy.js';

test('startup diagnostic reports the failing stage, exception and source location',()=>{
 const error=new TypeError("Cannot read properties of undefined (reading 'board')");
 error.stack="TypeError: failed\n    at onRoute (https://example.test/frontend/app.js?v=secret:712:14)";
 const result=startupFailureDiagnostic(error,'route');
 assert.match(result,/^stage=route \| TypeError \| Cannot read properties/);
 assert.match(result,/app.js:712/);
 assert.doesNotMatch(result,/https?:|secret/);
});

test('startup diagnostic redacts credentials, emails and query secrets',()=>{
 const error=Object.assign(new Error('Bearer abc123 access_token=private https://example.test/path?token=private alex@example.com'),{
  code:'NETWORK_UNAVAILABLE',status:503
 });
 const result=startupFailureDiagnostic(error,'workspace');
 assert.match(result,/code=NETWORK_UNAVAILABLE/);
 assert.match(result,/status=503/);
 assert.doesNotMatch(result,/abc123|private|example\.com|https?:/);
});

test('startup diagnostic bounds untrusted message and metadata',()=>{
 const error=Object.assign(new Error('x'.repeat(1000)),{name:'Bad<script>',code:'C'.repeat(200),status:0});
 const result=startupFailureDiagnostic(error,'unexpected');
 assert.ok(result.length<=420);
 assert.match(result,/stage=startup/);
 assert.doesNotMatch(result,/[<>]/);
});
