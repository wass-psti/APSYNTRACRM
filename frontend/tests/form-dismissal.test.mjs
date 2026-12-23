import test from 'node:test';
import assert from 'node:assert/strict';
import {isOverlayDismissClick,FORM_DISMISS_EVENT} from '../form-dismissal.js';

test('an editor backdrop has no dismiss action; read-only surfaces can opt in',()=>{
 const overlay={};
 assert.equal(isOverlayDismissClick({target:overlay},overlay,'[data-close]'),false);
 assert.equal(isOverlayDismissClick({target:overlay},overlay,'[data-close]',{allowBackdrop:true}),true);
 assert.equal(isOverlayDismissClick({target:overlay,defaultPrevented:true},overlay,'[data-close]',{allowBackdrop:true}),false);
 assert.equal(FORM_DISMISS_EVENT,'aps:form-dismiss');
});

test('only an enabled close control inside this overlay can dismiss it',()=>{
 const control={disabled:false};
 const overlay={contains:element=>element===control};
 const event={target:{closest:selector=>selector==='[data-close]'?control:null}};
 assert.equal(isOverlayDismissClick(event,overlay,'[data-close]'),true);
 assert.equal(isOverlayDismissClick(event,{contains:()=>false},'[data-close]'),false);
 assert.equal(isOverlayDismissClick(event,overlay,'[data-cancel]'),false);
 control.disabled=true;
 assert.equal(isOverlayDismissClick(event,overlay,'[data-close]'),false);
});
