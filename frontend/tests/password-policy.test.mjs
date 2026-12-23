import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthClient} from '../session.js';
import {renderAuthMarkup} from '../auth/markup.js';
import {
 PASSWORD_MIN_LENGTH,PASSWORD_MAX_LENGTH,validatePassword,
 applyRecoveredPassword
} from '../auth/account-flows.js';

test('shared password policy accepts six characters and preserves the 72-character maximum',()=>{
 assert.equal(PASSWORD_MIN_LENGTH,6);
 assert.equal(PASSWORD_MAX_LENGTH,72);
 for(const value of ['Abc123','Abc1234','Abc12345678','Abc123456789'])
  assert.equal(validatePassword(value),'',value);
 assert.equal(validatePassword('Abc12'),'Use a password between 6 and 72 characters.');
 assert.equal(validatePassword('A'.repeat(71)+'1'),'');
 assert.equal(validatePassword('A'.repeat(72)+'1'),'Use a password between 6 and 72 characters.');
 assert.match(validatePassword('abcdef'),/letter and one number/);
 assert.match(validatePassword('123456'),/letter and one number/);
});

test('password reset and confirmation controls render the shared minimum and maximum',()=>{
 const markup=renderAuthMarkup({mode:'reset',resetReady:true});
 assert.equal((markup.match(/minlength="6"/g)||[]).length,2);
 assert.equal((markup.match(/maxlength="72"/g)||[]).length,2);
 assert.match(markup,/at least 6 characters/);
 assert.doesNotMatch(markup,/at least 12 characters|minlength="12"/);
});

test('signed-in password change rejects five characters before network activity and accepts six',async()=>{
 const client=Object.create(AuthClient.prototype);
 client.session={access_token:'existing-session'};
 const calls=[];
 client.authorized=async(path,options)=>{calls.push({path,options});return {};};

 await assert.rejects(client.changePassword('Abc12'),error=>{
  assert.equal(error.status,400);
  assert.match(error.message,/6 and 72/);
  return true;
 });
 assert.equal(calls.length,0);

 assert.equal(await client.changePassword('Abc123'),true);
 assert.deepEqual(calls,[{
  path:'/auth/v1/user',
  options:{method:'PUT',body:{password:'Abc123'}}
 }]);
});

test('recovery accepts a six-character password while retaining identity and confirmation checks',async()=>{
 const calls=[];
 let cleared=0;
 const auth={
  call:async(path,options)=>{
   calls.push({path,options});
   if(path==='/auth/v1/user'&&options?.method!=='PUT')return {id:'account-six'};
   return {};
  },
  clear(){cleared++;}
 };
 const recovery={accessToken:'R'.repeat(64),userId:'account-six'};
 const result=await applyRecoveredPassword(auth,recovery,'Abc123','Abc123');
 assert.deepEqual(result,{passwordChanged:true,globalRevoked:true});
 assert.equal(calls[1].options.body.password,'Abc123');
 assert.equal(cleared,1);

 const before=calls.length;
 await assert.rejects(applyRecoveredPassword(auth,recovery,'Abc12','Abc12'),/6 and 72/);
 await assert.rejects(applyRecoveredPassword(auth,recovery,'Abc123','Other1'),/do not match/);
 assert.equal(calls.length,before,'invalid passwords must not reach the provider');
});
