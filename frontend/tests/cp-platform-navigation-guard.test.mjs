import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreNavigation,preserveNavigation} from '../navigation/navigation-state.js';

test('navigation restoration refuses an obsolete URL',()=>{
 const win={location:{href:'https://example.test/#/new'},scrollX:0,scrollY:0,scrollTo(){assert.fail('obsolete scroll restoration');}};
 const root={isConnected:true,ownerDocument:{defaultView:win},querySelectorAll(){assert.fail('obsolete DOM traversal');}};
 restoreNavigation(root,{route:'https://example.test/#/old'});
});
test('synchronous commit preserves return value and skips restoration on trusted interaction',()=>{
 const listeners=new Map();
 const win={location:{href:'https://example.test/#/same'},scrollX:0,scrollY:0,scrollTo(){assert.fail('overrode interaction');}};
 const doc={defaultView:win,activeElement:null,addEventListener(t,f){listeners.set(t,f);},removeEventListener(t){listeners.delete(t);}};
 const root={isConnected:true,ownerDocument:doc,contains(){return false;},querySelectorAll(){return [];}};
 assert.equal(preserveNavigation(root,()=>{listeners.get('wheel')({isTrusted:true});win.scrollY=90;return 7;}),7);
 assert.equal(win.scrollY,90);assert.equal(listeners.size,0);
});
