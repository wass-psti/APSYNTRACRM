import test from 'node:test';
import assert from 'node:assert/strict';
import {canEditFRTRequest} from '../apps/FundTracker/registry-model.js';

const row={requestId:'33333333-3333-4333-8333-333333333333'};
const own={...row,canEditOwn:true};
for(const [name,request,role,expected] of [
 ['owner eligible',own,'REQUESTOR',true],
 ['other or absent eligibility',row,'REQUESTOR',false],
 ['explicit ineligibility',{...row,canEditOwn:false},'REQUESTOR',false],
 ['string eligibility is not accepted',{...row,canEditOwn:'true'},'REQUESTOR',false],
 ['numeric eligibility is not accepted',{...row,canEditOwn:1},'REQUESTOR',false],
 ['null row',null,'REQUESTOR',false],
 ['missing id',{canEditOwn:true},'REQUESTOR',false],
 ['empty id',{requestId:'',canEditOwn:true},'REQUESTOR',false],
 ['unsupported role',own,'UNKNOWN',false],
 ['unsigned role',own,null,false],
 ['finance manager unchanged',row,'FINANCE_MANAGER',true],
 ['finance approver unchanged',row,'FINANCE_APPROVER',true],
 ['general manager unchanged',row,'GENERAL_MANAGER',true],
 ['manager still requires id',{},'GENERAL_MANAGER',false]
])test(name,()=>assert.equal(canEditFRTRequest(request,role),expected));
