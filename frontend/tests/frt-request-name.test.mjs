import test from 'node:test';
import assert from 'node:assert/strict';
import {generateFRTRequestName} from '../frt-request-name.js';

test('generates a title from one category, company account, and amount',()=>{
 assert.equal(generateFRTRequestName({companyCode:'WASS',items:[{category:'Office Supplies',amount:'1200.50'}]}),
  'Office Supplies - WASS - 1,200.50');
});
test('deduplicates categories and totals cents exactly',()=>{
 assert.equal(generateFRTRequestName({companyCode:'PSTI',items:[
  {category:'Materials',amount:'0.10'},{category:'Freight',amount:'0.20'},{category:'Materials',amount:'0.05'}
 ]}),'Materials, Freight - PSTI - 0.35');
});
test('rejects missing, invalid, zero, and excessive values',()=>{
 for(const input of [{},{companyCode:'WASS',items:[]},{companyCode:'',items:[{category:'Fuel',amount:'1.00'}]},
  {companyCode:'WASS',items:[{category:'Fuel',amount:'0'}]},{companyCode:'WASS',items:[{category:'Fuel',amount:'1.001'}]},
  {companyCode:'WASS',items:[{category:'',amount:'1.00'}]},{companyCode:'WASS',items:[{category:'x'.repeat(181),amount:'1.00'}]},
  {companyCode:'WASS',items:Array.from({length:101},()=>({category:'Fuel',amount:'1.00'}))}])
  assert.equal(generateFRTRequestName(input),'');
});
test('caps the title at the existing database limit',()=>{
 const title=generateFRTRequestName({companyCode:'WASS',items:Array.from({length:20},(_,index)=>({
  category:'Expense Category '+index+' with a long descriptive name',amount:'1.00'}))});
 assert.ok(title.length<=250);
 assert.match(title,/\+\d+ more - WASS - 20\.00$/);
});
