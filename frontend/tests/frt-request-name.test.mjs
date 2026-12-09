import test from 'node:test';
import assert from 'node:assert/strict';
import {generateFRTRequestName} from '../frt-request-name.js';

test('generates the exact single-category title from company and amount',()=>{
 assert.equal(generateFRTRequestName({
  companyCode:'WASS',
  items:[{category:'Office Supplies',amount:'1200.50'}]
 }),'Office Supplies - WASS - 1,200.50');
});

test('combines distinct categories and totals exact decimal cents',()=>{
 assert.equal(generateFRTRequestName({
  companyCode:'PSTI',
  items:[
   {category:'Materials',amount:'0.10'},
   {category:'Freight',amount:'0.20'},
   {category:'Materials',amount:'0.05'}
  ]
 }),'Materials, Freight - PSTI - 0.35');
});

test('rejects incomplete, invalid, zero, and over-limit source values',()=>{
 for(const input of [
  {},
  {companyCode:'WASS',items:[]},
  {companyCode:'',items:[{category:'Fuel',amount:'1.00'}]},
  {companyCode:'WASS',items:[{category:'Fuel',amount:'0'}]},
  {companyCode:'WASS',items:[{category:'Fuel',amount:'1.001'}]},
  {companyCode:'WASS',items:[{category:'',amount:'1.00'}]}
 ]){
  assert.equal(generateFRTRequestName(input),'');
 }
});

test('keeps the generated title within the existing 250-character RPC limit',()=>{
 const title=generateFRTRequestName({
  companyCode:'WASS',
  items:Array.from({length:20},(_,index)=>({
   category:'Expense Category '+index+' with a long descriptive name',
   amount:'1.00'
  }))
 });
 assert.ok(title.length<=250);
 assert.match(title,/\+\d+ more - WASS - 20\.00$/);
});
