import test from "node:test";
import assert from "node:assert/strict";
import {initialDemo,applyDemo,available} from "../lib/demo-operations.ts";
const qty=(s:ReturnType<typeof initialDemo>,id:string)=>s.stock.find(x=>x.id===id)!.quantity;
test("stock identity, location and movement validation are atomic",()=>{
 let s=initialDemo();const {id,quantity,...item}=s.stock[0];
 assert.throws(()=>applyDemo(s,{type:"item",item}),/SKU already/);
 assert.throws(()=>applyDemo(s,{type:"item",id,item:{...item,company:"PSTI"}}),/Location/);
 assert.throws(()=>applyDemo(s,{type:"movement",stockId:id,delta:-13,reason:"Issue"}),/available/);
 assert.equal(qty(s,id),12);assert.equal(s.movements.length,0);
 s=applyDemo(s,{type:"movement",stockId:id,delta:10,reason:"Receive"});assert.equal(qty(s,id),22);assert.equal(s.movements[0].before,12);assert.equal(s.movements[0].after,22);
 s=applyDemo(s,{type:"location",location:{company:"WASS",name:"New warehouse",storeroom:"Stores",area:"A",bin:"01"}});
 s=applyDemo(s,{type:"item",item:{...item,location:s.locations.at(-1)!.id}});
 assert.equal(s.stock.at(-1)!.quantity,0);
});
test("transfer reserves, dispatches once, and supports partial receiving",()=>{
 let s=initialDemo();s=applyDemo(s,{type:"transfer",stockId:"7",destination:"psti-lab",quantity:30,draft:false});
 const id=s.transfers[0].id;assert.equal(available(s,"7"),30);assert.equal(qty(s,"7"),60);
 assert.throws(()=>applyDemo(s,{type:"movement",stockId:"7",delta:-31,reason:"Issue"}));
 s=applyDemo(s,{type:"transfer-step",id,step:"approve"});s=applyDemo(s,{type:"transfer-step",id,step:"dispatch"});
 assert.equal(qty(s,"7"),30);assert.throws(()=>applyDemo(s,{type:"transfer-step",id,step:"dispatch"}));
 s=applyDemo(s,{type:"transfer-step",id,step:"receive",quantity:10});assert.equal(qty(s,"2"),28);assert.equal(s.transfers[0].status,"Partially received");
 assert.throws(()=>applyDemo(s,{type:"transfer-step",id,step:"receive",quantity:21}));
 s=applyDemo(s,{type:"transfer-step",id,step:"receive",quantity:20});assert.equal(qty(s,"2"),48);assert.equal(s.transfers[0].status,"Received");assert.equal(qty(s,"2")+qty(s,"7"),78);
 assert.throws(()=>applyDemo(s,{type:"transfer-step",id,step:"receive",quantity:1}));
});
test("requisitions partial issue and return preserve exact ledger",()=>{
 let s=applyDemo(initialDemo(),{type:"requisition",stockId:"1",quantity:8,department:"IT",purpose:"Office"});
 const id=s.requisitions[0].id;s=applyDemo(s,{type:"requisition-step",id,step:"approve"});
 s=applyDemo(s,{type:"requisition-step",id,step:"issue",quantity:3});assert.equal(qty(s,"1"),9);
 s=applyDemo(s,{type:"requisition-step",id,step:"issue",quantity:5});assert.equal(qty(s,"1"),4);
 assert.throws(()=>applyDemo(s,{type:"requisition-step",id,step:"return",quantity:9}));
 s=applyDemo(s,{type:"requisition-step",id,step:"return",quantity:8});assert.equal(qty(s,"1"),12);assert.equal(s.requisitions[0].status,"Returned");
});
test("purchase reference partial receipts cannot overreceive",()=>{
 let s=applyDemo(initialDemo(),{type:"purchase-receive",id:"DEMO-PO-001",quantity:25});
 assert.equal(qty(s,"1"),37);assert.equal(s.purchases[0].received,25);
 assert.throws(()=>applyDemo(s,{type:"purchase-receive",id:"DEMO-PO-001",quantity:76}));
 s=applyDemo(s,{type:"purchase-receive",id:"DEMO-PO-001",quantity:75});assert.equal(qty(s,"1"),112);
 assert.throws(()=>applyDemo(s,{type:"purchase-receive",id:"DEMO-PO-001",quantity:1}));
});
test("draft does not reserve and cancel releases reservation",()=>{
 let s=applyDemo(initialDemo(),{type:"transfer",stockId:"7",destination:"psti-lab",quantity:40,draft:true});
 const id=s.transfers[0].id;assert.equal(available(s,"7"),60);
 s=applyDemo(s,{type:"transfer-step",id,step:"submit"});assert.equal(available(s,"7"),20);
 s=applyDemo(s,{type:"transfer-step",id,step:"cancel"});assert.equal(available(s,"7"),60);
});
