import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {modalRecoveryKind,installModalRecoveryAction} from '../modal-recovery.js';

// Exercise the actual shared host function, not a copy of its catch logic.
const source=readFileSync(new URL('../app.js',import.meta.url),'utf8');
const start=source.indexOf('function openModal(title,fields,submit,');
const end=source.indexOf('\nfunction openFRTCollabPanel(',start);
assert.ok(start>=0&&end>start);
const implementation=source.slice(start,end);
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};

class Element {
 constructor(){
  this.listeners=new Map();this.attributes=new Map();this.dataset={};
  this.isConnected=true;this.disabled=false;this.textContent='';
  this.classList={add(){},remove(){}};
 }
 addEventListener(name,handler){const list=this.listeners.get(name)||[];list.push(handler);this.listeners.set(name,list);}
 setAttribute(name,value){this.attributes.set(name,value);}
 removeAttribute(name){this.attributes.delete(name);}
 focus(){}
 insertAdjacentHTML(){}
 async fire(name){const event={currentTarget:this,preventDefault(){},stopPropagation(){}};await Promise.all((this.listeners.get(name)||[]).map(fn=>fn(event)));}
}
class View extends Element {
 constructor(){
  super();this.button=new Element();this.button.type='submit';
  this.form=new Element();this.form.insertBefore=node=>{this.feedback=node;};
  this.actionRow=new Element();
 }
 querySelector(selector){
  if(selector==='form')return this.form;
  if(selector==='[type="submit"]')return this.button.type==='submit'?this.button:null;
  if(selector==='[data-modal-feedback]')return this.feedback||null;
  if(selector==='.modal-actions')return this.actionRow;
  return null;
 }
 detach(){this.isConnected=false;this.button.isConnected=false;this.form.isConnected=false;}
}
function harness(){
 const notices=[],toasts=[];
 const doc={activeElement:null,createElement:()=>new View(),body:{append(){}}};
 const root={querySelector:()=>null};
 const factory=new Function('document','root','FormData','notice','toast','modalRecoveryKind','installModalRecoveryAction','e','oiIcon','oiSubmitIcon','isOverlayDismissClick',
  'let modal=null;function hideModal(){if(modal){modal.detach();modal=null;}}\n'+implementation+'\nreturn {open:openModal,current:()=>modal,close:hideModal};');
 const host=factory(doc,root,class {constructor(form){this.form=form;}},error=>notices.push(error.message),message=>toasts.push(message),modalRecoveryKind,installModalRecoveryAction,String,()=>'',()=>'',()=>false);
 const open=(submit,options)=>{host.open('Fixture','',submit,options);return host.current();};
 return {...host,open,notices,toasts};
}

test('obsolete modal rejection cannot display feedback or change successor; double submit dispatches once',async()=>{
 const h=harness(),delay=deferred();let writes=0;
 const old=h.open(()=>{writes++;return delay.promise;});
 const first=old.form.fire('submit');await old.form.fire('submit');
 assert.equal(writes,1);assert.equal(old.button.disabled,true);
 const next=h.open(()=>{writes++;});
 delay.reject(Error('old validation failure'));await first;
 assert.deepEqual(h.notices,[]);assert.equal(h.current(),next);assert.equal(next.button.disabled,false);
 await next.form.fire('submit');assert.equal(writes,2);assert.equal(h.current(),null);
 assert.deepEqual(h.toasts,['Changes saved.']);
});
test('obsolete modal success cannot close a successor or show an obsolete toast',async()=>{
 const h=harness(),delay=deferred();let writes=0;
 const old=h.open(()=>{writes++;return delay.promise;});
 const pending=old.form.fire('submit'),next=h.open(async()=>{});
 delay.resolve();await pending;
 assert.equal(writes,1);assert.equal(h.current(),next);assert.deepEqual(h.toasts,[]);assert.deepEqual(h.notices,[]);
});
test('current validation failure enables explicit retry and current success closes',async()=>{
 const h=harness();let writes=0;
 const view=h.open(async()=>{if(++writes===1)throw Error('current validation failure');},{submitLabel:'Confirm'});
 await view.form.fire('submit');
 assert.deepEqual(h.notices,['current validation failure']);assert.equal(view.button.disabled,false);
 assert.equal(view.button.type,'submit');assert.equal(view.button.textContent,'Confirm');
 await view.form.fire('submit');assert.equal(writes,2);assert.equal(h.current(),null);assert.deepEqual(h.toasts,['Changes saved.']);
});
test('current conflict recovery remains non-submitting and suppresses late failure after replacement',async()=>{
 const h=harness(),delay=deferred();let writes=0,reads=0;
 const view=h.open(async()=>{writes++;throw Object.assign(Error('conflict'),{status:409});},{
  disableOnConflict:true,recoveryAction:()=>{reads++;return delay.promise;}
 });
 await view.form.fire('submit');assert.equal(view.button.type,'button');assert.equal(view.button.disabled,false);
 assert.deepEqual(h.notices,['conflict']);
 const pending=view.button.fire('click');await view.button.fire('click');assert.equal(reads,1);
 const next=h.open(async()=>{});delay.reject(Error('obsolete refresh failure'));await pending;
 assert.deepEqual(h.notices,['conflict']);assert.equal(h.current(),next);assert.equal(writes,1);assert.equal(next.button.disabled,false);
});
test('active recovery error stays visible, retries only readback and successful recovery closes',async()=>{
 const h=harness();let writes=0,reads=0;
 const view=h.open(async()=>{writes++;throw Object.assign(Error('conflict'),{status:409});},{
  disableOnConflict:true,recoveryAction:async()=>{if(++reads===1)throw Error('active refresh failed');}
 });
 await view.form.fire('submit');await view.button.fire('click');
 assert.deepEqual(h.notices,['conflict','active refresh failed']);
 assert.equal(view.button.type,'button');assert.equal(view.button.disabled,false);
 await view.button.fire('click');assert.equal(reads,2);assert.equal(writes,1);assert.equal(h.current(),null);
});
test('uncertain write remains disabled, partial recovery stays non-submitting',async()=>{
 const h=harness();let writes=0;
 const uncertain=h.open(async()=>{writes++;throw Object.assign(Error('readback unknown'),{schemaOutcomeUncertain:true});});
 await uncertain.form.fire('submit');await uncertain.form.fire('submit');
 assert.equal(writes,1);assert.equal(uncertain.button.disabled,true);assert.equal(uncertain.button.textContent,'Close and verify board');
 const partial=h.open(async()=>{writes++;throw Object.assign(Error('partial delete'),{code:'BOARD_DELETE_PARTIAL_OR_UNCERTAIN'});});
 await partial.form.fire('submit');
 assert.equal(writes,2);assert.equal(partial.button.type,'button');assert.equal(partial.button.disabled,false);assert.equal(partial.feedback.textContent,'partial delete');
});
